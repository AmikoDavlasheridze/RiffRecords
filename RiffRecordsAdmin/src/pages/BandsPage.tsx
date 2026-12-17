import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SafeImage } from "../components/SafeImage";
import { useAdmin } from "../context/AdminContext";

export function BandsPage() {
  const {
    bands,
    vinyls,
    setTopbarMeta,
    openCreateBandModal,
    openEditBandModal,
    promptDeleteBand,
  } = useAdmin();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  useEffect(() => {
    setTopbarMeta({
      title: "Bands",
      subtitle: "Click any band to manage its vinyls and tracklists",
    });
  }, [setTopbarMeta]);

  const vinylCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    vinyls.forEach((v) => {
      counts[v.bandId] = (counts[v.bandId] || 0) + 1;
    });
    return counts;
  }, [vinyls]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return bands;
    return bands.filter(
      (b) =>
        (b.bandName || "").toLowerCase().includes(term) ||
        (b.genre || "").toLowerCase().includes(term) ||
        (b.slug || "").toLowerCase().includes(term)
    );
  }, [bands, search]);

  return (
    <section className="view-section">
      <div className="toolbar">
        <div className="toolbar-controls">
          <input
            className="search-input"
            type="search"
            placeholder="Search band or genre…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={openCreateBandModal}
        >
          + New Band
        </button>
      </div>

      <div className="cards-grid">
        {filtered.length === 0 ? (
          <div className="panel empty-state">No bands match your search.</div>
        ) : (
          filtered.map((band) => {
            const count = vinylCounts[band.bandId] || 0;
            const openBand = () => navigate(`/bands/${band.bandId}`);

            return (
              <article
                key={band.bandId}
                className="band-card is-clickable"
                tabIndex={0}
                role="button"
                aria-label={`Open ${band.bandName} vinyls`}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("button")) return;
                  openBand();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    if ((e.target as HTMLElement).closest("button")) return;
                    e.preventDefault();
                    openBand();
                  }
                }}
              >
                <div className="band-thumb-wrap">
                  <SafeImage url={band.bandPicture} alt={band.bandName} />
                </div>

                <div className="band-card-body">
                  <span className="eyebrow">{band.genre}</span>
                  <h3>{band.bandName}</h3>
                  <div className="band-card-meta">
                    /{band.slug} · {count} vinyl{count === 1 ? "" : "s"}
                  </div>
                </div>

                <div className="band-card-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    onClick={() => void openEditBandModal(band.bandId)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-xs"
                    onClick={() => promptDeleteBand(band)}
                  >
                    Delete
                  </button>
                  <span className="band-card-open">Vinyls →</span>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
