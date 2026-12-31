"use client";

import { Check, Lock } from "lucide-react";
import { useState } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { DEFAULT_THEME, THEMES, type Mode } from "@/lib/themes";
import { FREE_THEMES } from "@/lib/pro";
import { useAuth } from "@/components/auth/Auth";
import { DeleteAccount } from "@/components/auth/DeleteAccount";
import { usePro } from "@/components/pro/Pro";
import { ThemePreview } from "@/components/layout/ThemePicker";
import { DataVault } from "@/components/layout/DataVault";
import { KeyBox } from "@/components/ai/KeyBox";
import { ReminderDelivery } from "@/components/command/Reminders";
import { MailSettings } from "@/components/command/CollegeMail";
import { CHAT_PROVIDERS, chatModels, geminiModels, saveChatCfg, saveGeminiCfg, useAiConfig, type ChatProviderId } from "@/lib/ai";
import { cn } from "@/lib/utils";
import { Choice, Row, SettingsPage } from "./SettingsKit";
import { DeviceSync } from "./StudiesSettings";

/** What applies across Sepra, plus reminders and college mail. */
export function PaperSettings() {
  return (
    <SettingsPage>
      <Appearance />
      <AiKeys />
      <Row id="reminders" title="Reminders" about="How reminders reach you, for the Reminders page and for term dates.">
        <ReminderDelivery />
      </Row>
      <Row id="college-mail" title="College mail" about="Which mail Sepra reads when it summarises your inbox. Your mail stays in this browser.">
        <MailSettings />
      </Row>
    </SettingsPage>
  );
}

/** Where everything is kept, and how to take it with you. */
export function DataSettings() {
  const { session } = useAuth();
  return (
    <SettingsPage>
      <Row id="devices" title="Sync across devices" about="Pro keeps every section, its settings and your linked AI keys the same on each device you sign in to.">
        <DeviceSync />
      </Row>
      <Row id="data" title="Your data" about="Everything is kept on this device. Download a backup, restore one, or erase it all.">
        <DataVault asText />
      </Row>
      {session && (
        <Row id="leaving" title="Delete your account" about="Removes your account and everything kept in it: synced entries, reminders and Pro. Entries on your other devices stay there until you erase them.">
          <DeleteAccount />
        </Row>
      )}
      <p className="text-[17px] text-parchment-dim">
        Read what Sepra keeps, and where, on the{" "}
        <a href="/privacy" className="link">
          privacy page
        </a>
        .
      </p>
    </SettingsPage>
  );
}

function Appearance() {
  const [themeId, setThemeId] = useLocalStorage<string>("theme", DEFAULT_THEME.id);
  const [mode, setMode] = useLocalStorage<Mode>("mode", "auto");
  const { isPro, openDialog } = usePro();
  const locked = (id: string) => !isPro && !FREE_THEMES.includes(id);
  return (
    <Row id="appearance" title="Edition and light" about="Each edition has a day and a night printing. Auto follows your device.">
      <Choice<Mode>
        label="Day or night"
        value={mode}
        onChange={setMode}
        options={[
          { value: "auto", label: "Auto" },
          { value: "light", label: "Day" },
          { value: "dark", label: "Night" },
        ]}
      />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {THEMES.map((t) => {
          const on = t.id === themeId;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={on}
              onClick={() => (locked(t.id) ? openDialog() : setThemeId(t.id))}
              className={cn("relative overflow-hidden border text-left", on ? "border-parchment ring-1 ring-parchment" : "border-parchment/20 hover:border-parchment/60")}
            >
              <ThemePreview t={t} />
              <span className="flex items-center justify-between border-t border-parchment/20 px-3 py-2 font-sans text-[13px] font-semibold">
                {t.name}
                {on ? <Check size={14} /> : locked(t.id) ? <span className="flex items-center gap-1 text-parchment-muted"><Lock size={11} /> Pro</span> : null}
              </span>
            </button>
          );
        })}
      </div>
    </Row>
  );
}

function AiKeys() {
  const { chat, gemini, ready } = useAiConfig();
  const [provider, setProvider] = useState<ChatProviderId>("groq");
  const [adding, setAdding] = useState<"" | "chat" | "gemini">("");
  if (!ready) return null;
  return (
    <Row id="ai" title="AI keys" about="Your own keys run the assistant, mail summaries, timetable import and FIRAC notes. They stay in your browser and sync only to your own devices.">
      <ul className="divide-y divide-parchment/20 border-y border-parchment/20">
        <li className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span className="font-sans text-[14px]">
            <span className="font-semibold">Assistant</span>{" "}
            <span className="text-parchment-muted">{chat ? `· ${CHAT_PROVIDERS[chat.provider].name} key linked` : "· no key"}</span>
          </span>
          <span className="flex gap-3 font-sans text-[13px] font-semibold">
            <button className="underline-offset-4 hover:underline" onClick={() => setAdding(adding === "chat" ? "" : "chat")}>
              {chat ? "Change" : "Link a key"}
            </button>
            {chat && (
              <button className="text-parchment-muted underline-offset-4 hover:text-parchment hover:underline" onClick={() => saveChatCfg(null)}>
                Remove
              </button>
            )}
          </span>
        </li>
        {adding === "chat" && (
          <li className="space-y-3 py-3">
            <Choice<ChatProviderId> label="Service" value={provider} onChange={setProvider} options={(Object.keys(CHAT_PROVIDERS) as ChatProviderId[]).map((id) => ({ value: id, label: CHAT_PROVIDERS[id].name }))} />
            <KeyBox
              key={provider}
              intro={CHAT_PROVIDERS[provider].blurb}
              steps={[`Open the ${CHAT_PROVIDERS[provider].name} link below and sign in.`, 'Click "Create API key" and copy it.', "Paste it here."]}
              link={{ href: CHAT_PROVIDERS[provider].keyUrl, label: CHAT_PROVIDERS[provider].keyLabel }}
              test={(key) => chatModels({ provider, key }, true)}
              onSave={(key) => {
                saveChatCfg({ provider, key });
                setAdding("");
              }}
            />
          </li>
        )}
        <li className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span className="font-sans text-[14px]">
            <span className="font-semibold">Gemini</span> <span className="text-parchment-muted">{gemini ? "· key linked" : "· no key"} (mail, timetable photos, FIRAC)</span>
          </span>
          <span className="flex gap-3 font-sans text-[13px] font-semibold">
            <button className="underline-offset-4 hover:underline" onClick={() => setAdding(adding === "gemini" ? "" : "gemini")}>
              {gemini ? "Change" : "Link a key"}
            </button>
            {gemini && (
              <button className="text-parchment-muted underline-offset-4 hover:text-parchment hover:underline" onClick={() => saveGeminiCfg(null)}>
                Remove
              </button>
            )}
          </span>
        </li>
        {adding === "gemini" && (
          <li className="py-3">
            <KeyBox
              intro="Gemini is free and reads long mail and photos well."
              steps={["Open the Google AI Studio link below and sign in.", 'Click "Create API key" and copy it.', "Paste it here."]}
              link={{ href: "https://aistudio.google.com/apikey", label: "aistudio.google.com/apikey" }}
              test={(key) => geminiModels(key, true)}
              onSave={(key) => {
                saveGeminiCfg({ key });
                setAdding("");
              }}
            />
          </li>
        )}
      </ul>
    </Row>
  );
}
