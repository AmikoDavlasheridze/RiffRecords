import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { storeApi } from "../api/client";
import { useCart } from "../context/CartContext";
import type { BandDetails, BandVinyl } from "../types/models";
import { formatDuration, isSafeHttpUrl } from "../utils/format";

export function BandDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { addToCart, justAddedIds } = useCart();

  const [band, setBand] = useState<BandDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(false);
  const [selectedVinylId, setSelectedVinylId] = useState<number | null>(null);

  const albumDetailsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title = "Band — RiffRecords";
    setSelectedVinylId(null);

    if (!id) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setError(false);

    storeApi
      .getBandById(id, controller.signal)
      .then((data) => {
        if (!data) {
          setBand(null);
          setNotFound(true);
        } else {
          setBand(data);
          document.title = `${data.bandName} — RiffRecords`;
        }
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        console.error(err);
        setError(true);
        setLoading(false);
      });

    return () => controller.abort();
  }, [id]);

  const selectedVinyl: BandVinyl | null =
    band?.vinyls.find((v) => v.vinylId === selectedVinylId) ?? null;

  function handleSelectVinyl(vinylId: number) {
    setSelectedVinylId(vinylId);
    window.requestAnimationFrame(() => {
      albumDetailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function handleAddVinyl(vinyl: BandVinyl) {
    addToCart({
      productId: String(vinyl.vinylId),
      albumTitle: vinyl.albumTitle,
      price: vinyl.price,
      image: vinyl.image,
    });
  }

  if (!id) {
    return (
      <main className="band-details-page">
        <div className="empty-state">
          <h2>No band selected</h2>
          <p>
            Go back to the{" "}
            <Link to="/shop" style={{ color: "var(--color-accent)" }}>
              Shop
            </Link>{" "}
            and pick one.
          </p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="band-details-page">
        <div className="empty-state">
          <h2>Something went wrong</h2>
          <p>Couldn&apos;t load the catalog. Is the API running?</p>
        </div>
      </main>
    );
  }

  if (!loading && notFound) {
    return (
      <main className="band-details-page">
        <div className="empty-state">
          <h2>Band not found</h2>
          <p>&quot;{id}&quot; doesn&apos;t match anything in the catalog.</p>
        </div>
      </main>
    );
  }

  const vinylCount = band?.vinyls?.length ?? 0;

  return (
    <main className="band-details-page">
      <section className="band-hero">
        <div className="container">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link to="/shop" className="crumb-link">
              ← Shop
            </Link>
            <span className="crumb-sep">/</span>
            <span className="crumb-current">{band?.bandName ?? "Band"}</span>
          </nav>

          <div className="band-hero-inner">
            <div className="band-image-frame">
              {band && isSafeHttpUrl(band.bandPicture) && (
                <img className="band-image" src={band.bandPicture} alt={band.bandName} />
              )}
            </div>

            <div className="band-hero-info">
              <div className="band-hero-top">
                <div>
                  <span className="band-genre">{band?.genre ?? ""}</span>
                  <h1>{loading ? "Loading…" : band?.bandName}</h1>
                  {band && (
                    <p className="band-meta-line">
                      /{band.slug} · {vinylCount} vinyl{vinylCount === 1 ? "" : "s"}
                    </p>
                  )}
                </div>

                {band && (
                  <Link
                    className="btn btn-outline btn-sm"
                    to={`/bands/${encodeURIComponent(String(band.bandId))}/bio`}
                  >
                    Full Biography →
                  </Link>
                )}
              </div>

              {band?.bio && <p className="band-bio">{band.bio}</p>}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2>Discography &amp; Vinyls</h2>
          </div>

          <div className="grid">
            {!loading && band && vinylCount === 0 && (
              <p className="band-meta-line">No vinyl pressings listed for this band yet.</p>
            )}

            {band?.vinyls.map((v) => {
              const isSelected = selectedVinylId === v.vinylId;
              const isJustAdded = justAddedIds.has(String(v.vinylId));
              const outOfStock = v.stock === 0;

              return (
                <div
                  key={v.vinylId}
                  className={`vinyl-card${isSelected ? " is-selected" : ""}`}
                  tabIndex={0}
                  role="button"
                  aria-label={`Show details for ${v.albumTitle}`}
                  onClick={() => handleSelectVinyl(v.vinylId)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectVinyl(v.vinylId);
                    }
                  }}
                >
                  <div className="card-media">
                    {isSafeHttpUrl(v.image) && <img src={v.image} alt={v.albumTitle} />}
                  </div>

                  <div className="card-body">
                    <span className="eyebrow">{v.releaseYear}</span>
                    <h3>{v.albumTitle}</h3>
                    <span className="price">${v.price.toFixed(2)}</span>
                    <span className={outOfStock ? "stock-out" : "stock-in"}>
                      {outOfStock ? "Out of stock" : `${v.stock} in stock`}
                    </span>
                  </div>

                  <div className="card-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-block add-to-cart"
                      disabled={outOfStock || isJustAdded}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddVinyl(v);
                      }}
                    >
                      {outOfStock ? "Out of Stock" : isJustAdded ? "Added ✓" : "Add to Cart"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {band && selectedVinyl && (
        <section className="section album-details" ref={albumDetailsRef}>
          <div className="container album-layout">
            {isSafeHttpUrl(selectedVinyl.image) ? (
              <img
                className="album-cover"
                src={selectedVinyl.image}
                alt={selectedVinyl.albumTitle}
              />
            ) : (
              <div className="album-cover" />
            )}

            <div className="album-info">
              <div className="album-head">
                <span className="eyebrow">
                  {band.bandName} · {selectedVinyl.releaseYear}
                </span>
                <h2>{selectedVinyl.albumTitle}</h2>
              </div>

              <dl className="album-meta">
                <div>
                  <dt>Label</dt>
                  <dd>{selectedVinyl.label ?? "—"}</dd>
                </div>
                <div>
                  <dt>Released</dt>
                  <dd>{selectedVinyl.releaseYear}</dd>
                </div>
                <div>
                  <dt>Runtime</dt>
                  <dd>{formatDuration(selectedVinyl.runtimeSeconds)}</dd>
                </div>
                <div>
                  <dt>Tracks</dt>
                  <dd>{selectedVinyl.tracks?.length ?? 0}</dd>
                </div>
              </dl>

              {selectedVinyl.description && (
                <p className="album-description">{selectedVinyl.description}</p>
              )}

              {(selectedVinyl.tracks?.length ?? 0) > 0 && (
                <>
                  <h3 className="tracklist-title">Tracklist</h3>
                  <ol className="tracklist">
                    {selectedVinyl.tracks.map((track) => (
                      <li
                        key={`${selectedVinyl.vinylId}-${track.trackNumber}-${track.name}`}
                        className={track.isFamous ? "is-famous" : undefined}
                      >
                        <span className="track-no">
                          {String(track.trackNumber).padStart(2, "0")}
                        </span>
                        <span className="track-name">
                          {track.name}
                          {track.isFamous && <span className="famous-badge">Most famous</span>}
                        </span>
                        <span className="track-length">
                          {formatDuration(track.durationSeconds)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </>
              )}

              <div className="album-buy">
                <span className="price">${selectedVinyl.price.toFixed(2)}</span>
                <span className={selectedVinyl.stock === 0 ? "stock-out" : "stock-in"}>
                  {selectedVinyl.stock === 0
                    ? "Out of stock"
                    : `${selectedVinyl.stock} in stock`}
                </span>
                <button
                  type="button"
                  className="btn btn-primary add-to-cart"
                  disabled={
                    selectedVinyl.stock === 0 ||
                    justAddedIds.has(String(selectedVinyl.vinylId))
                  }
                  onClick={() => handleAddVinyl(selectedVinyl)}
                >
                  {selectedVinyl.stock === 0
                    ? "Out of Stock"
                    : justAddedIds.has(String(selectedVinyl.vinylId))
                      ? "Added ✓"
                      : "Add to Cart"}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
