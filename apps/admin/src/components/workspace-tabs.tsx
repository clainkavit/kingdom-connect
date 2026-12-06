"use client";

import { Tabs } from "@base-ui/react/tabs";

export function WorkspaceTabs({
  label,
  defaultValue,
  tabs,
}: {
  label: string;
  defaultValue: string;
  tabs: readonly { key: string; label: string; content: React.ReactNode }[];
}) {
  return (
    <Tabs.Root defaultValue={defaultValue} className="flex min-w-0 flex-col gap-4">
      <Tabs.List
        aria-label={label}
        className="flex flex-wrap gap-1 rounded-xl border bg-card p-1.5"
      >
        {tabs.map((tab) => (
          <Tabs.Tab
            key={tab.key}
            value={tab.key}
            className="min-h-12 rounded-lg px-3 text-sm font-semibold text-ink-2 hover:bg-surface-2 data-active:bg-blue-soft data-active:text-primary"
          >
            {tab.label}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {tabs.map((tab) => (
        <Tabs.Panel key={tab.key} value={tab.key} className="min-w-0">
          {tab.content}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}
