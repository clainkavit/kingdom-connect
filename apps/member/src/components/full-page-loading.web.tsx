export function FullPageLoading() {
  const kiswahili = typeof document !== "undefined" && document.documentElement.lang === "sw";

  return (
    <main className="kc-boot">
      <div className="kc-boot-glow" aria-hidden="true" />
      <div className="kc-boot-content">
        <div className="kc-boot-word" data-word="Kingdom Connect" aria-hidden="true">
          Kingdom Connect
        </div>
        <p role="status">{kiswahili ? "Inapakia…" : "Loading…"}</p>
      </div>
    </main>
  );
}
