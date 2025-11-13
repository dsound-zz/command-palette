import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import styles from "./styles.module.css";

type HotkeyModifier = "meta" | "ctrl" | "alt" | "shift";

export type Command = {
  id: string;
  label: string;
  subtitle?: string;
  keywords?: string[];
  shortcut?: string[];
  icon?: React.ReactNode;
  group?: string;
  tags?: string[];
  badge?: string;
  disabled?: boolean;
  priority?: number;
  href?: string;
  onSelect?: () => void;
  closeOnSelect?: boolean;
  metadata?: Record<string, string | number | boolean>;
};

export type CommandPaletteProps = {
  commands: Command[];
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  hotkey?: string;
  placeholder?: string;
  emptyState?: React.ReactNode;
  accentColor?: string;
  maxVisibleCommands?: number;
  loading?: boolean;
  loadingText?: string;
  recentStorageKey?: string;
  maxRecent?: number;
  onQueryChange?: (query: string) => void;
  renderFooter?: React.ReactNode;
  pinnedCommandIds?: string[];
  allowCreate?: boolean;
  createLabel?:
    | string
    | ((query: string) => string)
    | { label: string; hint?: string };
  onCreate?: (query: string) => void;
  description?: string;
  ariaLabel?: string;
};

type InternalCommand = Command & {
  _score: number;
  _isPinned: boolean;
  _isRecent: boolean;
};

const defaultHotkey = "meta+k";
const RECENT_FALLBACK_KEY = "command-palette-recent";
const DEFAULT_MAX_RECENT = 8;
const DEFAULT_MAX_VISIBLE = 12;

const isMac = typeof navigator !== "undefined" && /mac os/i.test(navigator.userAgent);

const normalize = (value: string) => value.trim().toLowerCase();

const tokenize = (value: string) =>
  normalize(value)
    .split(/\s+/)
    .filter(Boolean);

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const computeScore = (command: Command, queryTokens: string[]) => {
  if (queryTokens.length === 0) {
    return command.priority ?? 0;
  }

  const haystacks = [
    command.label,
    command.subtitle,
    ...(command.keywords ?? []),
    ...(command.tags ?? []),
  ]
    .filter(Boolean)
    .map((value) => normalize(String(value)));

  let score = command.priority ?? 0;
  let matchedAllTokens = true;

  for (const token of queryTokens) {
    let matchedToken = false;
    for (const haystack of haystacks) {
      if (haystack === token) {
        score += 6;
        matchedToken = true;
        break;
      }
      if (haystack.startsWith(token)) {
        score += 4;
        matchedToken = true;
        break;
      }
      if (haystack.includes(token)) {
        score += 2;
        matchedToken = true;
        break;
      }
    }
    if (!matchedToken) {
      matchedAllTokens = false;
      break;
    }
  }

  if (!matchedAllTokens) {
    return -1;
  }

  return score;
};

const highlightMatch = (text: string, query: string) => {
  if (!query.trim()) {
    return text;
  }

  const tokens = Array.from(
    new Set(
      tokenize(query).sort((a, b) => b.length - a.length)
    )
  ).filter(Boolean);

  if (tokens.length === 0) {
    return text;
  }

  const pattern = tokens.map(escapeRegExp).join("|");
  const regex = new RegExp(`(${pattern})`, "gi");

  const parts = text.split(regex);
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <mark key={index} className={styles.highlight}>
        {part}
      </mark>
    ) : (
      part
    )
  );
};

const parseHotkey = (hotkey: string) =>
  tokenize(hotkey).flatMap((token) => token.split("+")).filter(Boolean);

const matchesHotkey = (
  event: KeyboardEvent,
  hotkey: string | undefined,
  isFieldFocused: boolean
) => {
  const keys = parseHotkey(hotkey ?? defaultHotkey);
  if (keys.length === 0) {
    return false;
  }

  const key = keys[keys.length - 1];
  const modifiers = new Set<HotkeyModifier>(
    keys.slice(0, -1).map((value) => value as HotkeyModifier)
  );

  const requiredMeta = modifiers.has("meta");
  const requiredCtrl = modifiers.has("ctrl");
  const requiredAlt = modifiers.has("alt");
  const requiredShift = modifiers.has("shift");

  const metaPressed = isMac ? event.metaKey : event.ctrlKey;
  if (requiredMeta && !metaPressed) {
    return false;
  }
  if (!requiredMeta && metaPressed && !modifiers.has("meta")) {
    return false;
  }

  if (requiredCtrl && !event.ctrlKey) {
    return false;
  }
  if (!requiredCtrl && event.ctrlKey && !requiredMeta && !isMac) {
    return false;
  }
  if (requiredAlt !== event.altKey) {
    return false;
  }
  if (requiredShift !== event.shiftKey) {
    return false;
  }

  const pressedKey = event.key.toLowerCase();
  return pressedKey === key;
};

const focusTrapSelectors = [
  "a[href]",
  "button:not([disabled])",
  "textarea:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
];

const useFocusTrap = (isActive: boolean, containerRef: React.RefObject<HTMLDivElement>) => {
  useEffect(() => {
    if (!isActive || !containerRef.current) {
      return;
    }

    const container = containerRef.current;
    const focusable = Array.from(
      container.querySelectorAll<HTMLElement>(focusTrapSelectors.join(","))
    );

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || focusable.length === 0) {
        return;
      }

      if (event.shiftKey) {
        if (document.activeElement === first) {
          last.focus();
          event.preventDefault();
        }
        return;
      }

      if (document.activeElement === last) {
        first.focus();
        event.preventDefault();
      }
    };

    container.addEventListener("keydown", handleKeyDown);
    return () => container.removeEventListener("keydown", handleKeyDown);
  }, [isActive, containerRef]);
};

const useRecentCommands = (
  storageKey: string | undefined,
  maxRecent: number
) => {
  const key = storageKey ?? RECENT_FALLBACK_KEY;
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setRecent(parsed as string[]);
        }
      }
    } catch {
      // Ignore parsing errors
    }
  }, [key]);

  const addRecent = useCallback(
    (commandId: string) => {
      setRecent((previous) => {
        const updated = [commandId, ...previous.filter((id) => id !== commandId)].slice(
          0,
          maxRecent
        );
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(key, JSON.stringify(updated));
          } catch {
            // Ignore write errors
          }
        }
        return updated;
      });
    },
    [key, maxRecent]
  );

  return { recent, addRecent };
};

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  commands,
  isOpen: isOpenProp,
  onOpenChange,
  hotkey = defaultHotkey,
  placeholder = "Search commands…",
  emptyState,
  accentColor = "hsl(221, 83%, 53%)",
  maxVisibleCommands = DEFAULT_MAX_VISIBLE,
  loading = false,
  loadingText = "Crunching results…",
  recentStorageKey,
  maxRecent = DEFAULT_MAX_RECENT,
  onQueryChange,
  renderFooter,
  pinnedCommandIds = [],
  allowCreate = false,
  createLabel = "Create",
  onCreate,
  description = "Quick actions and navigation",
  ariaLabel = "Command palette dialog",
}) => {
  const [isOpenInternal, setIsOpenInternal] = useState<boolean>(false);
  const isControlled = typeof isOpenProp === "boolean";
  const isOpen = isControlled ? Boolean(isOpenProp) : isOpenInternal;

  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const paletteRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const { recent, addRecent } = useRecentCommands(recentStorageKey, maxRecent);

  useFocusTrap(isOpen, paletteRef);

  useEffect(() => {
    if (!isOpen || !paletteRef.current) {
      return;
    }
    const timeout = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [isOpen]);

  const toggleOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setIsOpenInternal(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const isInputField =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if (matchesHotkey(event, hotkey, isInputField)) {
        event.preventDefault();
        toggleOpen(!isOpen);
      }

      if (!isOpen) {
        return;
      }

      if (event.key === "Escape") {
        toggleOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hotkey, isOpen, toggleOpen]);

  useEffect(() => {
    if (!isOpen && query) {
      setQuery("");
    }
  }, [isOpen]);

  const queryTokens = useMemo(() => tokenize(query), [query]);

  const pinnedSet = useMemo(
    () => new Set(pinnedCommandIds),
    [pinnedCommandIds]
  );

  const commandMap = useMemo(() => {
    const map = new Map<string, Command>();
    for (const command of commands) {
      map.set(command.id, command);
    }
    return map;
  }, [commands]);

  const enhancedCommands = useMemo<InternalCommand[]>(() => {
    return commands
      .map((command) => {
        const baseScore = computeScore(command, queryTokens);
        const isPinned = pinnedSet.has(command.id);
        const isRecent = recent.includes(command.id);
        const score =
          baseScore +
          (isPinned ? 10 : 0) +
          (isRecent && queryTokens.length === 0 ? 5 : 0);
        return {
          ...command,
          _score: score,
          _isPinned: isPinned,
          _isRecent: isRecent,
        };
      })
      .filter((command) => command._score >= 0 && !command.disabled)
      .sort((a, b) => b._score - a._score);
  }, [commands, queryTokens, pinnedSet, recent]);

  const groupedCommands = useMemo(() => {
    const groups = new Map<string, InternalCommand[]>();

    const addToGroup = (groupName: string, command: InternalCommand) => {
      const group = groups.get(groupName);
      if (group) {
        group.push(command);
      } else {
        groups.set(groupName, [command]);
      }
    };

    for (const command of enhancedCommands) {
      if (queryTokens.length === 0 && command._isRecent) {
        addToGroup("Recent", command);
        continue;
      }

      if (queryTokens.length === 0 && command._isPinned) {
        addToGroup("Pinned", command);
        continue;
      }

      addToGroup(command.group ?? "General", command);
    }

    return Array.from(groups.entries()).map(([group, items]) => ({
      group,
      items: items.slice(0, maxVisibleCommands),
    }));
  }, [enhancedCommands, queryTokens.length, maxVisibleCommands]);

  useEffect(() => {
    if (!isOpen) {
      setActiveId(null);
      return;
    }

    if (enhancedCommands.length > 0) {
      setActiveId((previous) => {
        if (previous && enhancedCommands.some((command) => command.id === previous)) {
          return previous;
        }
        return enhancedCommands[0].id;
      });
    } else {
      setActiveId(null);
    }
  }, [enhancedCommands, isOpen]);

  const scrollIntoView = useCallback((id: string) => {
    if (!scrollContainerRef.current) {
      return;
    }
    const container = scrollContainerRef.current;
    const element = container.querySelector<HTMLElement>(`[data-command-id="${id}"]`);
    if (!element) return;

    const { offsetTop, offsetHeight } = element;
    const { scrollTop, clientHeight } = container;

    if (offsetTop < scrollTop) {
      container.scrollTo({ top: offsetTop, behavior: "smooth" });
    } else if (offsetTop + offsetHeight > scrollTop + clientHeight) {
      container.scrollTo({
        top: offsetTop + offsetHeight - clientHeight,
        behavior: "smooth",
      });
    }
  }, []);

  const moveActive = useCallback(
    (direction: 1 | -1) => {
      if (enhancedCommands.length === 0) {
        return;
      }
      const index = enhancedCommands.findIndex((command) => command.id === activeId);
      const nextIndex = index === -1 ? 0 : (index + direction + enhancedCommands.length) % enhancedCommands.length;
      const nextCommand = enhancedCommands[nextIndex];
      setActiveId(nextCommand.id);
      scrollIntoView(nextCommand.id);
    },
    [activeId, enhancedCommands, scrollIntoView]
  );

  const closePalette = useCallback(() => toggleOpen(false), [toggleOpen]);

  const handleSelect = useCallback(
    (command: InternalCommand) => {
      if (command.disabled) {
        return;
      }

      addRecent(command.id);
      command.onSelect?.();
      if (command.href) {
        window.open(command.href, "_blank", "noopener,noreferrer");
      }

      if (command.closeOnSelect ?? true) {
        closePalette();
      }
    },
    [addRecent, closePalette]
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        moveActive(1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        moveActive(-1);
      } else if (event.key === "Enter") {
        event.preventDefault();
        const command = enhancedCommands.find((item) => item.id === activeId);
        if (command) {
          handleSelect(command);
        } else if (allowCreate && onCreate && query.trim()) {
          onCreate(query.trim());
          closePalette();
        }
      }
    },
    [
      activeId,
      allowCreate,
      closePalette,
      enhancedCommands,
      handleSelect,
      moveActive,
      onCreate,
      query,
    ]
  );

  const handleOverlayClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) {
        closePalette();
      }
    },
    [closePalette]
  );

  const renderCreateRow = allowCreate && query.trim() ? (
    <button
      type="button"
      className={styles.createRow}
      onClick={() => {
        if (!onCreate) return;
        onCreate(query.trim());
        closePalette();
      }}
    >
      <span className={styles.createIcon}>＋</span>
      <span className={styles.createCopy}>
        {typeof createLabel === "function"
          ? createLabel(query.trim())
          : typeof createLabel === "string"
          ? `${createLabel} “${query.trim()}”`
          : `${createLabel.label} “${query.trim()}”`}
      </span>
      {typeof createLabel === "object" && createLabel.hint ? (
        <span className={styles.createHint}>{createLabel.hint}</span>
      ) : null}
    </button>
  ) : null;

  const renderShortcut = (shortcut: Command["shortcut"]) => {
    if (!shortcut?.length) return null;
    return (
      <span className={styles.shortcut}>
        {shortcut.map((key) => (
          <kbd key={key}>{key}</kbd>
        ))}
      </span>
    );
  };

  return (
    <>
      <style>
        {`:root {
            --command-palette-accent: ${accentColor};
          }`}
      </style>
      <button
        type="button"
        className={styles.hiddenActivator}
        aria-haspopup="dialog"
        onClick={() => toggleOpen(true)}
      >
        Open command palette
      </button>
      {isOpen ? (
        <div
          className={styles.overlay}
          role="presentation"
          onMouseDown={handleOverlayClick}
        >
          <div
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
            aria-describedby={description ? "command-palette-description" : undefined}
            ref={paletteRef}
            tabIndex={-1}
            onKeyDown={handleKeyDown}
          >
            <div className={styles.header}>
              <div>
                <h2 className={styles.title}>Command Center</h2>
                {description ? (
                  <p id="command-palette-description" className={styles.description}>
                    {description}
                  </p>
                ) : null}
              </div>
              <div className={styles.badge}>
                <span className={styles.metaKey}>
                  {isMac ? "⌘" : "Ctrl"}
                </span>
                <span className={styles.metaKey}>K</span>
              </div>
            </div>
            <div className={styles.searchRow}>
              <div className={styles.iconArea} aria-hidden>
                🔍
              </div>
              <input
                ref={searchInputRef}
                className={styles.searchInput}
                placeholder={placeholder}
                value={query}
                onChange={(event) => {
                  const nextQuery = event.target.value;
                  setQuery(nextQuery);
                  onQueryChange?.(nextQuery);
                }}
                aria-label="Search commands"
              />
              {query ? (
                <button
                  type="button"
                  className={styles.clearButton}
                  onClick={() => setQuery("")}
                  aria-label="Clear query"
                >
                  ⨯
                </button>
              ) : null}
            </div>

            <div
              className={styles.results}
              ref={scrollContainerRef}
              role="listbox"
              aria-activedescendant={activeId ?? undefined}
            >
              {loading ? (
                <div className={styles.loadingState} role="status" aria-live="polite">
                  <span className={styles.spinner} aria-hidden />
                  <span>{loadingText}</span>
                </div>
              ) : null}

              {!loading && enhancedCommands.length === 0 ? (
                <div className={styles.emptyState} role="status">
                  {emptyState ?? (
                    <div>
                      <h3>No matches just yet</h3>
                      <p>Try a different keyword or create a new command.</p>
                    </div>
                  )}
                </div>
              ) : null}

              {!loading
                ? groupedCommands.map(({ group, items }) => (
                    <div key={group} className={styles.group}>
                      <div className={styles.groupHeader}>
                        <span>{group}</span>
                        <span className={styles.groupCount}>{items.length}</span>
                      </div>
                      <div role="group">
                        {items.map((command) => (
                          <button
                            key={command.id}
                            data-command-id={command.id}
                            role="option"
                            aria-selected={activeId === command.id}
                            id={command.id}
                            tabIndex={-1}
                            className={
                              activeId === command.id
                                ? `${styles.commandRow} ${styles.commandRowActive}`
                                : styles.commandRow
                            }
                            onMouseEnter={() => setActiveId(command.id)}
                            onClick={() => handleSelect(command)}
                          >
                            <div className={styles.commandMain}>
                              <span className={styles.commandIcon} aria-hidden>
                                {command.icon ?? "✨"}
                              </span>
                              <span className={styles.commandCopy}>
                                <span className={styles.commandLabel}>
                                  {highlightMatch(command.label, query)}
                                </span>
                                {command.subtitle ? (
                                  <span className={styles.commandSubtitle}>
                                    {highlightMatch(command.subtitle, query)}
                                  </span>
                                ) : null}
                              </span>
                            </div>
                            <div className={styles.commandMeta}>
                              {command.badge ? (
                                <span className={styles.commandBadge}>
                                  {command.badge}
                                </span>
                              ) : null}
                              {command.tags?.length ? (
                                <span className={styles.commandTags}>
                                  {command.tags.map((tag) => (
                                    <span key={tag}>{tag}</span>
                                  ))}
                                </span>
                              ) : null}
                              {renderShortcut(command.shortcut)}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                : null}
            </div>

            {renderCreateRow}

            <div className={styles.footer}>
              <div className={styles.footerHints}>
                <span>
                  <kbd>↑</kbd>/<kbd>↓</kbd> navigate
                </span>
                <span>
                  <kbd>Enter</kbd> run
                </span>
                <span>
                  <kbd>Esc</kbd> close
                </span>
              </div>
              {renderFooter ?? (
                <div className={styles.footerMeta}>
                  <span>Supercharge productivity like it’s 2025.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
};

export const useCommandPalette = () => {
  const [isOpen, setOpen] = useState(false);
  const open = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((previous) => !previous), []);
  return { isOpen, open, close, toggle, setOpen };
};

export const attachHotkeyHelper = (hotkey: string = defaultHotkey) => {
  const keys = parseHotkey(hotkey)
    .map((key) => key.toUpperCase())
    .join(" + ");
  return isMac ? keys.replace("META", "⌘") : keys.replace("META", "CTRL");
};

export const getCommandById = (
  commands: Command[],
  id: string | undefined
) => {
  if (!id) return undefined;
  return commands.find((command) => command.id === id);
};

