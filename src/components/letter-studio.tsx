"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { LetterSheet } from "@/components/letter-sheet";
import {
  DEFAULT_FIELDS,
  buildLetter,
  clearFields,
  loadFields,
  saveFields,
  type AddressForm,
  type Arrangement,
  type Emphasis,
  type Greeting,
  type LetterFields,
} from "@/lib/letter";
import { UI } from "@/lib/ui-copy";

const A4_PX = 297 * 3.7795275591;

export function LetterStudio() {
  const [fields, setFields] = useState<LetterFields>(() => loadFields());
  const [copied, setCopied] = useState(false);
  const [fits, setFits] = useState(true);
  const sheetRef = useRef<HTMLDivElement>(null);
  const copy = UI[fields.lang];
  const letter = useMemo(() => buildLetter(fields), [fields]);

  useEffect(() => {
    saveFields(fields);
  }, [fields]);

  useEffect(() => {
    document.documentElement.lang = fields.lang === "pt" ? "pt-BR" : "en";
  }, [fields.lang]);

  useEffect(() => {
    const node = sheetRef.current?.querySelector(".sheet");
    if (!node) return;
    const measure = () => {
      const wideEnough = node.getBoundingClientRect().width > 680;
      setFits(!wideEnough || node.scrollHeight <= A4_PX + 4);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [letter]);

  function patch(partial: Partial<LetterFields>) {
    setFields((current) => ({ ...current, ...partial }));
  }

  async function copyLetter() {
    try {
      await navigator.clipboard.writeText(letter.plainText);
    } catch {
      const area = document.createElement("textarea");
      area.value = letter.plainText;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  function reset() {
    clearFields();
    setFields(DEFAULT_FIELDS);
  }

  const why = fields.lang === "en" ? fields.whyEn : fields.whyPt;

  return (
    <div className="desk">
      <aside className="panel no-print">
        <header className="panel-intro">
          <p className="kicker">{copy.kicker}</p>
          <h2>{copy.title}</h2>
          <p>{copy.lede}</p>
        </header>

        <section className="panel-block">
          <h3>{copy.language}</h3>
          <div className="choice-row" role="group" aria-label={copy.language}>
            <Choice
              pressed={fields.lang === "en"}
              onClick={() => patch({ lang: "en" })}
            >
              {copy.english}
            </Choice>
            <Choice
              pressed={fields.lang === "pt"}
              onClick={() => patch({ lang: "pt" })}
            >
              {copy.portuguese}
            </Choice>
          </div>
        </section>

        <section className="panel-block">
          <h3>{copy.roleSection}</h3>
          <Field label={copy.company} htmlFor="company" hint={copy.companyHint}>
            <Input
              id="company"
              value={fields.company}
              placeholder={copy.companyPlaceholder}
              onChange={(event) => patch({ company: event.target.value })}
              className="field-input"
            />
          </Field>
          <Field label={copy.jobTitle} htmlFor="role">
            <Input
              id="role"
              value={fields.role}
              placeholder={copy.jobPlaceholder}
              onChange={(event) => patch({ role: event.target.value })}
              className="field-input"
            />
          </Field>
          <fieldset className="choice-set">
            <legend>{copy.greeting}</legend>
            <div className="choice-row">
              <Choice
                pressed={fields.greeting === "team"}
                onClick={() => patch({ greeting: "team" satisfies Greeting })}
              >
                {copy.greetingTeam}
              </Choice>
              <Choice
                pressed={fields.greeting === "person"}
                onClick={() => patch({ greeting: "person" })}
              >
                {copy.greetingPerson}
              </Choice>
            </div>
          </fieldset>
          {fields.greeting === "person" ? (
            <>
              <Field label={copy.recipient} htmlFor="recipient">
                <Input
                  id="recipient"
                  value={fields.recipient}
                  placeholder={copy.recipientPlaceholder}
                  onChange={(event) => patch({ recipient: event.target.value })}
                  className="field-input"
                />
              </Field>
              {fields.lang === "pt" ? (
              <fieldset className="choice-set">
                <legend>{copy.addressAs}</legend>
                <div className="choice-row">
                  {(
                    [
                      ["neutral", copy.addressNeutral],
                      ["feminine", copy.addressFeminine],
                      ["masculine", copy.addressMasculine],
                    ] as const
                  ).map(([value, label]) => (
                    <Choice
                      key={value}
                      pressed={fields.addressForm === value}
                      onClick={() =>
                        patch({ addressForm: value satisfies AddressForm })
                      }
                    >
                      {label}
                    </Choice>
                  ))}
                </div>
              </fieldset>
              ) : null}
            </>
          ) : null}
        </section>

        <section className="panel-block">
          <h3>{copy.emphasis}</h3>
          <div className="emphasis-list" role="radiogroup" aria-label={copy.emphasis}>
            {(
              [
                ["balanced", copy.balanced, copy.balancedHelp],
                ["platform", copy.platform, copy.platformHelp],
                ["trajectory", copy.trajectory, copy.trajectoryHelp],
              ] as const
            ).map(([value, label, help]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={fields.emphasis === value}
                className="emphasis-card"
                data-active={fields.emphasis === value}
                onClick={() => patch({ emphasis: value satisfies Emphasis })}
              >
                <span>{label}</span>
                <small>{help}</small>
              </button>
            ))}
          </div>
          <div className="floor-row">
            <div>
              <Label htmlFor="floor">{copy.floor}</Label>
              <p>{copy.floorHelp}</p>
            </div>
            <Switch
              id="floor"
              checked={fields.includeFloor}
              onCheckedChange={(checked) => patch({ includeFloor: checked })}
            />
          </div>
        </section>

        <section className="panel-block">
          <h3>{copy.arrangement}</h3>
          <div className="choice-row" role="group" aria-label={copy.arrangement}>
            {(
              [
                ["open", copy.open],
                ["remote", copy.remote],
                ["hybrid", copy.hybrid],
                ["onsite", copy.onsite],
              ] as const
            ).map(([value, label]) => (
              <Choice
                key={value}
                pressed={fields.arrangement === value}
                onClick={() => patch({ arrangement: value satisfies Arrangement })}
              >
                {label}
              </Choice>
            ))}
          </div>
          <Field label={copy.why} htmlFor="why">
            <Textarea
              id="why"
              value={why}
              maxLength={360}
              placeholder={copy.whyPlaceholder}
              onChange={(event) =>
                patch(
                  fields.lang === "en"
                    ? { whyEn: event.target.value }
                    : { whyPt: event.target.value },
                )
              }
              className="field-input min-h-24"
            />
          </Field>
        </section>

        <section className="panel-block sources">
          <h3>{copy.sourcesTitle}</h3>
          <p>{copy.sourcesBody}</p>
        </section>

        <div className="panel-actions">
          <Button type="button" size="lg" onClick={copyLetter}>
            {copied ? <Check /> : null}
            {copied ? copy.copied : copy.copy}
          </Button>
          <Button type="button" size="lg" variant="outline" onClick={() => window.print()}>
            <Printer />
            {copy.print}
          </Button>
          <Button type="button" size="lg" variant="ghost" onClick={reset}>
            <RotateCcw />
            {copy.reset}
          </Button>
        </div>
      </aside>

      <main className="stage">
        <div className="stage-meta no-print">
          <p>
            {letter.wordCount} {copy.words}
            <span aria-hidden="true"> · </span>
            {fits ? copy.fits : copy.overflows}
          </p>
          {fields.company.trim() ? null : <p className="warn">{copy.missingCompany}</p>}
        </div>
        <div ref={sheetRef} className="sheet-frame">
          <LetterSheet letter={letter} />
        </div>
      </main>

      <div className="mobile-bar no-print">
        <Button type="button" onClick={copyLetter}>
          {copied ? copy.copied : copy.copy}
        </Button>
        <Button type="button" variant="outline" onClick={() => window.print()}>
          {copy.print}
        </Button>
      </div>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

function Choice({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-active={pressed}
      className="choice"
      onClick={onClick}
    >
      {children}
    </button>
  );
}
