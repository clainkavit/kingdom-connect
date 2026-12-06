"use client";

import {
  checkEvent,
  checkTraining,
  formatDateTime,
  type EventDraft,
  type EventProblem,
  type Strings,
  type TrainingDraft,
  type TrainingFormat,
  type TrainingProblem,
  type IdeaSeeking,
  type IdeaStage,
} from "@kingdom-connect/shared";
import { useEffect, useState } from "react";
import type { EventModerationApi, PendingEvent } from "@/lib/events";
import type { IdeaModerationApi, PendingIdea } from "@/lib/ideas";
import type { PendingTraining, TrainingModerationApi } from "@/lib/training";
import { useLanguage } from "@/lib/language";
import { Field } from "./field";
import { EmptyState, ErrorState, LoadingRows } from "./states";
import { buttonVariants } from "./ui/button";

const problemText = (t: Strings, problem: EventProblem | "contact_details"): string =>
  ({
    title: t.eventProblemTitle,
    start: t.eventProblemStart,
    venue_or_link: t.eventProblemVenue,
    link: t.eventProblemLink,
    capacity: t.eventProblemCapacity,
    details: t.eventProblemDetails,
    contact_details: t.eventProblemContact,
  })[problem];

const fromServer: Record<string, EventProblem | "contact_details"> = {
  invalid_title: "title",
  invalid_details: "details",
  invalid_start: "start",
  venue_or_link_required: "venue_or_link",
  invalid_venue: "venue_or_link",
  invalid_link: "link",
  invalid_capacity: "capacity",
  contact_details: "contact_details",
};

const blank: EventDraft = {
  title: "",
  details: "",
  date: "",
  time: "",
  venue: "",
  link: "",
  capacity: "",
};

function AdminEventForm({ api, onDone }: { api: EventModerationApi; onDone: () => void }) {
  const { t } = useLanguage();
  const [form, setForm] = useState(blank);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof EventDraft) => (value: string) => setForm({ ...form, [key]: value });

  const publish = async () => {
    const local = checkEvent(form);
    if (local) return setProblem(problemText(t, local));
    setBusy(true);
    setProblem(null);
    try {
      const result = await api.post(form);
      if (result === "published") return onDone();
      const known = fromServer[result];
      setProblem(known ? problemText(t, known) : t.saveFailed);
    } catch {
      setProblem(t.saveFailed);
    }
    setBusy(false);
  };

  return (
    <form
      className="flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-card"
      onSubmit={(e) => e.preventDefault()}
    >
      <Field
        id="event-title"
        label={t.eventTitleLabel}
        value={form.title}
        onChange={set("title")}
      />
      <Field
        id="event-date"
        label={t.eventDateLabel}
        type="date"
        value={form.date}
        onChange={set("date")}
      />
      <Field
        id="event-time"
        label={`${t.eventTimeLabel} (${t.eventTimeHint})`}
        type="time"
        value={form.time}
        onChange={set("time")}
      />
      <Field
        id="event-venue"
        label={`${t.eventVenueLabel} (${t.eventVenueHint})`}
        value={form.venue}
        onChange={set("venue")}
      />
      <Field id="event-link" label={t.eventLinkLabel} value={form.link} onChange={set("link")} />
      <Field
        id="event-capacity"
        label={t.eventCapacityLabel}
        type="number"
        value={form.capacity}
        onChange={set("capacity")}
      />
      <Field
        id="event-details"
        label={t.eventDetailsLabel}
        multiline
        value={form.details}
        onChange={set("details")}
      />
      {problem ? (
        <p role="alert" className="text-sm text-bad-text">
          {problem}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={publish}
          className={buttonVariants({ size: "lg" })}
        >
          {t.adminEventPublish}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onDone}
          className={buttonVariants({ variant: "ghost", size: "lg" })}
        >
          {t.cancel}
        </button>
      </div>
    </form>
  );
}

const trainingProblemText = (t: Strings, problem: TrainingProblem | "contact_details"): string =>
  ({
    title: t.eventProblemTitle,
    provider: t.trainingProblemProvider,
    venue: t.trainingProblemVenue,
    start: t.eventProblemStart,
    seats: t.trainingProblemSeats,
    details: t.eventProblemDetails,
    contact_details: t.eventProblemContact,
  })[problem];

const trainingFromServer: Record<string, TrainingProblem | "contact_details"> = {
  invalid_title: "title",
  invalid_provider: "provider",
  invalid_details: "details",
  invalid_venue: "venue",
  invalid_start: "start",
  invalid_seats: "seats",
  contact_details: "contact_details",
};

const blankTraining: TrainingDraft = {
  title: "",
  provider: "",
  format: "in_person",
  details: "",
  venue: "",
  selfPaced: false,
  date: "",
  time: "",
  seats: "",
  downloadsAllowed: false,
};

function AdminTrainingForm({ api, onDone }: { api: TrainingModerationApi; onDone: () => void }) {
  const { t } = useLanguage();
  const [form, setForm] = useState(blankTraining);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set =
    (key: "title" | "provider" | "details" | "venue" | "date" | "time" | "seats") =>
    (value: string) =>
      setForm({ ...form, [key]: value });

  const publish = async () => {
    const local = checkTraining(form);
    if (local) return setProblem(trainingProblemText(t, local));
    setBusy(true);
    setProblem(null);
    try {
      const result = await api.post(form);
      if (result === "published") return onDone();
      const known = trainingFromServer[result];
      setProblem(known ? trainingProblemText(t, known) : t.saveFailed);
    } catch {
      setProblem(t.saveFailed);
    }
    setBusy(false);
  };

  return (
    <form
      className="flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-card"
      onSubmit={(e) => e.preventDefault()}
    >
      <Field
        id="training-title"
        label={t.eventTitleLabel}
        value={form.title}
        onChange={set("title")}
      />
      <Field
        id="training-provider"
        label={t.trainingProviderLabel}
        value={form.provider}
        onChange={set("provider")}
      />
      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-sm font-semibold text-foreground">{t.trainingFormatLabel}</legend>
        <span className="flex gap-4">
          {(["in_person", "online"] as TrainingFormat[]).map((format) => (
            <label
              key={format}
              className="flex min-h-[44px] items-center gap-2 text-sm text-foreground"
            >
              <input
                type="radio"
                name="training-format"
                checked={form.format === format}
                onChange={() => setForm({ ...form, format })}
              />
              {format === "online" ? t.trainingOnline : t.trainingInPerson}
            </label>
          ))}
        </span>
      </fieldset>
      {form.format === "in_person" ? (
        <Field
          id="training-venue"
          label={t.eventVenueLabel}
          value={form.venue}
          onChange={set("venue")}
        />
      ) : null}
      <label className="flex min-h-[44px] items-center gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={form.selfPaced}
          onChange={(e) => setForm({ ...form, selfPaced: e.target.checked })}
          className="size-4"
        />
        {t.trainingSelfPacedLabel}
      </label>
      {form.selfPaced ? null : (
        <>
          <Field
            id="training-date"
            label={t.eventDateLabel}
            type="date"
            value={form.date}
            onChange={set("date")}
          />
          <Field
            id="training-time"
            label={`${t.eventTimeLabel} (${t.eventTimeHint})`}
            type="time"
            value={form.time}
            onChange={set("time")}
          />
        </>
      )}
      <Field
        id="training-seats"
        label={t.trainingSeatsLabel}
        type="number"
        value={form.seats}
        onChange={set("seats")}
      />
      <Field
        id="training-details"
        label={t.eventDetailsLabel}
        multiline
        value={form.details}
        onChange={set("details")}
      />
      <label className="flex min-h-[44px] items-center gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={form.downloadsAllowed}
          onChange={(e) => setForm({ ...form, downloadsAllowed: e.target.checked })}
          className="size-4"
        />
        {t.trainingDownloadsLabel}
      </label>
      {problem ? (
        <p role="alert" className="text-sm text-bad-text">
          {problem}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={publish}
          className={buttonVariants({ size: "lg" })}
        >
          {t.adminEventPublish}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onDone}
          className={buttonVariants({ variant: "ghost", size: "lg" })}
        >
          {t.cancel}
        </button>
      </div>
    </form>
  );
}

function PendingRow({
  id,
  title,
  meta,
  details,
  decide,
  onDecided,
}: {
  id: string;
  title: string;
  meta: string;
  details: string | null;
  decide: (approve: boolean, reason: string) => Promise<string>;
  onDecided: () => void;
}) {
  const { t } = useLanguage();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const answer = async (approve: boolean) => {
    if (!approve && reason.trim() === "") return setProblem(t.moderationReasonRequired);
    setBusy(true);
    setProblem(null);
    try {
      const result = await decide(approve, reason);
      if (result === "ok") return onDecided();
      setProblem(
        result === "already_decided"
          ? t.moderationAlreadyDecided
          : result === "reason_has_contact_details"
            ? t.eventProblemContact
            : t.saveFailed,
      );
    } catch {
      setProblem(t.saveFailed);
    }
    setBusy(false);
  };

  return (
    <li className="grid gap-4 border-b p-4 last:border-b-0 sm:p-5">
      <div className="flex min-w-0 flex-col gap-2 [overflow-wrap:anywhere]">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        <p className="text-sm text-ink-2">{meta}</p>
        {details ? (
          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">{details}</p>
        ) : null}
      </div>
      {rejecting ? (
        <Field
          id={`reason-${id}`}
          label={t.moderationReasonLabel}
          multiline
          value={reason}
          onChange={setReason}
        />
      ) : null}
      {problem ? (
        <p role="alert" className="text-sm text-bad-text">
          {problem}
        </p>
      ) : null}
      <span className="flex flex-wrap gap-2">
        {rejecting ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => answer(false)}
              className={buttonVariants({ variant: "destructive" })}
            >
              {t.moderationSendBack}
            </button>
            <button
              type="button"
              onClick={() => setRejecting(false)}
              className={buttonVariants({ variant: "ghost" })}
            >
              {t.cancel}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => answer(true)}
              className={buttonVariants()}
            >
              {t.moderationApprove}
            </button>
            <button
              type="button"
              onClick={() => setRejecting(true)}
              className={buttonVariants({ variant: "outline" })}
            >
              {t.moderationSendBack}
            </button>
          </>
        )}
      </span>
    </li>
  );
}

type Queue = { events: PendingEvent[]; training: PendingTraining[]; ideas: PendingIdea[] };

const stageLabel = (t: Strings, stage: IdeaStage): string =>
  ({
    idea: t.ideaStageIdea,
    prototype: t.ideaStagePrototype,
    early_revenue: t.ideaStageEarlyRevenue,
    growing: t.ideaStageGrowing,
  })[stage];

const seekingLabel = (t: Strings, seeking: IdeaSeeking): string =>
  ({ investor: t.ideaSeekingInvestor, partner: t.ideaSeekingPartner, both: t.ideaSeekingBoth })[
    seeking
  ];

const tzs = (n: number) => `TZS ${n.toLocaleString("en-US")}`;

/** The whole idea for moderation: the summary members will see, then the confidential details. */
function ideaText(t: Strings, idea: PendingIdea): string {
  // Field labels without their "(optional)" note.
  const plain = (label: string) => label.replace(/\s*\([^)]*\)$/, "");
  return [
    idea.problem,
    `${t.ideaDescriptionLabel}: ${idea.description}`,
    idea.businessModel ? `${plain(t.ideaModelLabel)}: ${idea.businessModel}` : null,
    idea.market ? `${plain(t.ideaMarketLabel)}: ${idea.market}` : null,
    idea.financials ? `${plain(t.ideaFinancialsLabel)}: ${idea.financials}` : null,
    idea.team ? `${plain(t.ideaTeamLabel)}: ${idea.team}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** A04: the moderation queue. Ideas (I01), training (T01) and events (T03); opportunities join with O01. */
export function ModerationQueue({
  events,
  training,
  ideas,
}: {
  events: EventModerationApi;
  training: TrainingModerationApi;
  ideas: IdeaModerationApi;
}) {
  const { t, language } = useLanguage();
  const [items, setItems] = useState<Queue | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [posting, setPosting] = useState<"event" | "training" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([events.queue(), training.queue(), ideas.queue()]).then(
      ([e, tr, id]) => live && setItems({ events: e, training: tr, ideas: id }),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [events, training, ideas, attempt]);

  const reload = () => {
    setFailed(false);
    setItems(null);
    setAttempt((a) => a + 1);
  };
  const posted = () => {
    setPosting(null);
    setNotice(t.adminEventPublished);
  };
  const by = (username: string | null) => (username ? ` · ${t.moderationPostedBy(username)}` : "");

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-card sm:p-6">
        <h1 className="text-2xl font-bold text-primary sm:text-3xl">{t.adminNavModeration}</h1>
        <div className="flex flex-wrap gap-2">
          {(["event", "training"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              aria-expanded={posting === kind}
              onClick={() => {
                setNotice(null);
                setPosting(posting === kind ? null : kind);
              }}
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              {kind === "event" ? t.adminEventPost : t.adminTrainingPost}
            </button>
          ))}
        </div>
      </header>
      <div className="flex flex-col gap-5">
        {posting === "event" ? <AdminEventForm api={events} onDone={posted} /> : null}
        {posting === "training" ? <AdminTrainingForm api={training} onDone={posted} /> : null}
        {notice ? (
          <p role="status" className="text-sm text-foreground">
            {notice}
          </p>
        ) : null}
        {failed ? (
          <ErrorState message={t.eventsLoadFailed} onRetry={reload} />
        ) : !items ? (
          <LoadingRows />
        ) : items.events.length === 0 && items.training.length === 0 && items.ideas.length === 0 ? (
          <EmptyState title={t.moderationEmptyTitle} message={t.moderationEmptyMessage} />
        ) : (
          <>
            {items.ideas.length ? (
              <section className="overflow-hidden rounded-xl border bg-card shadow-card">
                <header className="flex items-center justify-between gap-3 border-b bg-surface-2 px-4 py-3 sm:px-5">
                  <h2 className="text-base font-semibold text-foreground">
                    {t.moderationIdeasTitle}
                  </h2>
                  <span className="rounded-lg bg-card px-2 py-1 text-sm font-semibold tabular-nums">
                    {items.ideas.length}
                  </span>
                </header>
                <ul>
                  {items.ideas.map((item) => (
                    <PendingRow
                      key={item.id}
                      id={item.id}
                      title={item.title}
                      meta={[
                        language === "sw" ? item.sectorSw : item.sectorEn,
                        stageLabel(t, item.stage),
                        seekingLabel(t, item.seeking),
                        item.investmentMin !== null || item.investmentMax !== null
                          ? [item.investmentMin, item.investmentMax]
                              .map((n) => (n === null ? "…" : tzs(n)))
                              .join(" – ")
                          : null,
                        t.moderationPostedBy(item.ownerUsername),
                        item.showOwner ? null : t.moderationIdeaAnonymous,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      details={ideaText(t, item)}
                      decide={(approve, reason) => ideas.decide(item.id, approve, reason)}
                      onDecided={reload}
                    />
                  ))}
                </ul>
              </section>
            ) : null}
            {items.training.length ? (
              <section className="overflow-hidden rounded-xl border bg-card shadow-card">
                <header className="flex items-center justify-between gap-3 border-b bg-surface-2 px-4 py-3 sm:px-5">
                  <h2 className="text-base font-semibold text-foreground">
                    {t.moderationTrainingTitle}
                  </h2>
                  <span className="rounded-lg bg-card px-2 py-1 text-sm font-semibold tabular-nums">
                    {items.training.length}
                  </span>
                </header>
                <ul>
                  {items.training.map((item) => (
                    <PendingRow
                      key={item.id}
                      id={item.id}
                      title={item.title}
                      meta={`${t.trainingBy(item.provider)} · ${
                        item.startsAt
                          ? formatDateTime(new Date(item.startsAt), language)
                          : t.trainingSelfPaced
                      } · ${item.format === "online" ? t.trainingOnline : (item.venue ?? t.trainingInPerson)} · ${
                        t.trainingSeatsLabel
                      } ${item.seats}${by(item.posterUsername)}`}
                      details={item.details}
                      decide={(approve, reason) => training.decide(item.id, approve, reason)}
                      onDecided={reload}
                    />
                  ))}
                </ul>
              </section>
            ) : null}
            {items.events.length ? (
              <section className="overflow-hidden rounded-xl border bg-card shadow-card">
                <header className="flex items-center justify-between gap-3 border-b bg-surface-2 px-4 py-3 sm:px-5">
                  <h2 className="text-base font-semibold text-foreground">
                    {t.moderationEventsTitle}
                  </h2>
                  <span className="rounded-lg bg-card px-2 py-1 text-sm font-semibold tabular-nums">
                    {items.events.length}
                  </span>
                </header>
                <ul>
                  {items.events.map((item) => (
                    <PendingRow
                      key={item.id}
                      id={item.id}
                      title={item.title}
                      meta={`${formatDateTime(new Date(item.startsAt), language)} · ${[
                        item.venue,
                        item.link,
                      ]
                        .filter(Boolean)
                        .join(
                          " · ",
                        )} · ${t.eventCapacityLabel} ${item.capacity}${by(item.posterUsername)}`}
                      details={item.details}
                      decide={(approve, reason) => events.decide(item.id, approve, reason)}
                      onDecided={reload}
                    />
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
