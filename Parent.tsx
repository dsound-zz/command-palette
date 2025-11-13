import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  attachHotkeyHelper,
  Command,
  CommandPalette,
  useCommandPalette,
} from "./Child";
import styles from "./styles.module.css";

const baseAccent = "hsl(265, 80%, 60%)";
const accentOptions = [
  { label: "Electric Violet", value: "hsl(265, 80%, 60%)" },
  { label: "Cyber Lime", value: "hsl(96, 80%, 52%)" },
  { label: "Sunset Orange", value: "hsl(16, 90%, 58%)" },
  { label: "Ice Blue", value: "hsl(197, 90%, 55%)" },
];

const formatCreateCopy = (query: string) => `Create smart action “${query}”`;

const parentCommandsBlueprint = (
  highlight: (message: string) => void
) =>
  [
    {
      id: "nav-dashboard",
      label: "Open executive dashboard",
      subtitle: "See KPIs, trends, and health metrics",
      icon: "📊",
      group: "Navigation",
      tags: ["analytics"],
      badge: "New",
      shortcut: ["G", "D"],
      onSelect: () => highlight("Opening dashboard…"),
    },
    {
      id: "nav-inbox",
      label: "Jump to unified inbox",
      subtitle: "Triage conversations across all channels",
      icon: "📬",
      group: "Navigation",
      tags: ["support"],
      shortcut: ["G", "I"],
      onSelect: () => highlight("Heading to inbox."),
    },
    {
      id: "workflow-handoff",
      label: "Start customer handoff workflow",
      subtitle: "Transfer active conversation to success manager",
      icon: "🤝",
      group: "Workflows",
      tags: ["automation", "handoff"],
      priority: 2,
      onSelect: () => highlight("Workflow initialized for handoff."),
    },
    {
      id: "workflow-escalate",
      label: "Escalate to incident response bridge",
      subtitle: "Trigger paging, war room, and broadcast updates",
      icon: "🚨",
      group: "Workflows",
      tags: ["incidents"],
      badge: "Critical",
      shortcut: ["E"],
      onSelect: () => highlight("Incident response bridge is spinning up."),
    },
    {
      id: "insight-health",
      label: "Show health insights for top customers",
      subtitle: "Surface churn risk and sentiment trends",
      icon: "🩺",
      group: "Insights",
      tags: ["ai", "health"],
      onSelect: () => highlight("Generating customer health insights…"),
    },
    {
      id: "insight-ai-summary",
      label: "Summarize last sprint with AI",
      subtitle: "Generate executive-ready summary from updates",
      icon: "🤖",
      group: "Insights",
      tags: ["ai", "summary"],
      shortcut: ["S"],
      onSelect: () => highlight("Asking AI to craft the sprint summary."),
    },
    {
      id: "settings-theme",
      label: "Toggle global dark mode",
      subtitle: "Respects device schedulers and user overrides",
      icon: "🎛️",
      group: "Preferences",
      tags: ["appearance"],
      onSelect: () => highlight("Dark mode toggled across surfaces."),
    },
    {
      id: "settings-alerts",
      label: "Tune smart alert signal",
      subtitle: "Adjust noise suppression and important signals",
      icon: "📡",
      group: "Preferences",
      tags: ["alerts"],
      onSelect: () => highlight("Alert thresholds recalibrated."),
    },
    {
      id: "link-help-center",
      label: "Open help center",
      subtitle: "Guides, tutorials, automation recipes",
      icon: "🧠",
      group: "Resources",
      href: "https://example.com/help-center",
      tags: ["docs"],
      onSelect: () => highlight("Launching documentation portal in a new tab."),
    },
    {
      id: "link-roadmap",
      label: "Peek at product roadmap",
      subtitle: "See what's next and what's shipping soon",
      icon: "🗺️",
      group: "Resources",
      href: "https://example.com/roadmap",
      tags: ["roadmap"],
      onSelect: () => highlight("Roadmap ready in a separate tab."),
    },
  ] satisfies Omit<Command, "metadata">[];

const randomId = () => Math.random().toString(36).slice(2);

const buildGeneratedCommands = (query: string): Command[] => {
  if (!query.trim()) return [];
  return Array.from({ length: 3 }).map((_, index) => {
    const id = `${query}-${index}`;
    return {
      id,
      label: `Automate “${query}” flow`,
      subtitle: "Spin up an adaptive workflow powered by AI agents",
      icon: "🧠",
      group: "AI Recommendations",
      tags: ["generated", query],
      onSelect: () => {
        // Intentionally empty; the parent component will override selections.
      },
      metadata: {
        generated: true,
        confidence: 0.78 + index * 0.06,
      },
    };
  });
};

const formatRemoteHint = (query: string) =>
  `Generating AI powered flows for “${query}”…`;

const createFooter = (
  selectedCommand: string | null,
  accent: string,
  helperText: string
) => (
  <div className={styles.footerStatus}>
    <span className={styles.statusDot} style={{ background: accent }} />
    <div>
      <p>{helperText}</p>
      <p className={styles.selectedCommand}>
        {selectedCommand ?? "Waiting for your next move…"}
      </p>
    </div>
  </div>
);

const Parent: React.FC = () => {
  const palette = useCommandPalette();
  const [accent, setAccent] = useState(baseAccent);
  const [selectedCommand, setSelectedCommand] = useState<string | null>(null);
  const [generatedCommands, setGeneratedCommands] = useState<Command[]>([]);
  const [liveQuery, setLiveQuery] = useState("");
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [helperText, setHelperText] = useState(
    "Try searching for a workflow, view, or insight."
  );

  useEffect(() => {
    if (!liveQuery.trim()) {
      setGeneratedCommands([]);
      setIsLoadingSuggestions(false);
      return;
    }

    setIsLoadingSuggestions(true);
    setHelperText(formatRemoteHint(liveQuery));
    const timeout = window.setTimeout(() => {
      const generated = buildGeneratedCommands(liveQuery).map((command) => ({
        ...command,
        onSelect: () => {
          setSelectedCommand(`Generated automation for “${liveQuery}” created.`);
          setHelperText("Automation spun up. You're unstoppable.");
        },
      }));
      setGeneratedCommands(generated);
      setIsLoadingSuggestions(false);
    }, 420);

    return () => window.clearTimeout(timeout);
  }, [liveQuery]);

  const highlight = useCallback((message: string) => {
    setSelectedCommand(message);
    setHelperText("Your command executed without breaking a sweat.");
  }, []);

  const commands = useMemo<Command[]>(() => {
    const blueprint = parentCommandsBlueprint(highlight);
    return [...blueprint, ...generatedCommands];
  }, [generatedCommands, highlight]);

  const pinnedIds = useMemo(
    () => ["nav-dashboard", "workflow-escalate", "insight-ai-summary"],
    []
  );

  const hotkeyHelper = attachHotkeyHelper();

  const handleCreate = useCallback(
    (query: string) => {
      const id = `${query}-${randomId()}`;
      const customCommand: Command = {
        id,
        label: `Launch ${query}`,
        subtitle: "Custom action created from your palette",
        icon: "🎯",
        group: "Your smart actions",
        tags: ["custom"],
        badge: "Custom",
        priority: 6,
        onSelect: () => {
          setSelectedCommand(`Custom action “${query}” launched.`);
          setHelperText("Your bespoke action is live. Iterate whenever you want.");
        },
      };
      setGeneratedCommands((previous) => [customCommand, ...previous]);
      setSelectedCommand(`Created bespoke action “${query}”.`);
      setHelperText("Your custom action is pinned under Smart Actions.");
    },
    []
  );

  return (
    <div className={styles.parent}>
      <header className={styles.hero}>
        <div>
          <h1>Command Center — everything, everywhere, all at once.</h1>
          <p>
            A production-grade command palette with fuzzy search, AI suggestions,
            keyboard superpowers, and delightful ergonomics. Press{" "}
            <span className={styles.hotkeyHelper}>{hotkeyHelper}</span> or tap
            the button below.
          </p>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.launchButton}
              onClick={palette.open}
            >
              Launch Command Center
            </button>
            <label className={styles.accentPicker}>
              Accent
              <select
                value={accent}
                onChange={(event) => setAccent(event.target.value)}
              >
                {accentOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <aside className={styles.panel}>
          <h2>What makes it cinematic?</h2>
          <ul>
            <li>Global hotkeys with safe focus trapping</li>
            <li>Local storage recents + pinned commands</li>
            <li>AI-assisted suggestions streaming live</li>
            <li>Composable footer, themeable accent, zero deps</li>
            <li>Keyboard-first UX with buttery highlights</li>
          </ul>
        </aside>
      </header>

      <section className={styles.telemetry}>
        <h3>Telemetry</h3>
        <div className={styles.telemetryGrid}>
          <article>
            <h4>Latest command</h4>
            <p>{selectedCommand ?? "No command yet. Run something epic."}</p>
          </article>
          <article>
            <h4>AI assist status</h4>
            <p>{helperText}</p>
          </article>
        </div>
      </section>

      <CommandPalette
        isOpen={palette.isOpen}
        onOpenChange={palette.setOpen}
        commands={commands}
        hotkey="meta+k"
        accentColor={accent}
        recentStorageKey="component-study-command-palette"
        pinnedCommandIds={pinnedIds}
        loading={isLoadingSuggestions}
        onQueryChange={(value) => setLiveQuery(value)}
        allowCreate
        createLabel={formatCreateCopy}
        onCreate={handleCreate}
        renderFooter={createFooter(selectedCommand, accent, helperText)}
        emptyState={
          <div className={styles.customEmpty}>
            <h3>No signal detected</h3>
            <p>Search for anything — commands, teams, automations & more.</p>
          </div>
        }
      />
    </div>
  );
};

export default Parent;

