import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { storeApi } from "../api/client";
import type { BandSummary, VinylSummary } from "../types/models";
import { isSafeHttpUrl } from "../utils/format";

export function ShopPage() {
  const [bands, setBands] = useState<BandSummary[]>([]);
  const [vinyls, setVinyls] = useState<VinylSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    document.title = "Shop — RiffRecords";
    const controller = new AbortController();

    Promise.all([
      storeApi.getBands(controller.signal),
      storeApi.getVinyls(controller.signal),
    ])
      .then(([bandsData, vinylsData]) => {
        setBands(Array.isArray(bandsData) ? bandsData : []);
        setVinyls(Array.isArray(vinylsData) ? vinylsData : []);
        setError(false);
        setLoaded(true);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        console.error(err);
        setError(true);
        setLoaded(true);
      });

    return () => controller.abort();
  }, []);

  const countText =
    loaded && !error
      ? `${bands.length} band${bands.length === 1 ? "" : "s"} · ${vinyls.length} vinyl${
          vinyls.length === 1 ? "" : "s"
        }`
      : "";

  return (
    <main>
      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2>All Bands</h2>
            <span className="see-all">{countText}</span>
          </div>

          <div className="grid">
            {error ? (
              <p className="stock-out">
                Couldn&apos;t load the catalog. Is the API running?
              </p>
            ) : (
              bands.map((band) => {
                const bandVinyls = vinyls.filter((v) => v.bandId === band.bandId);
                const minPrice = bandVinyls.length
                  ? `From $${Math.min(...bandVinyls.map((v) => v.price)).toFixed(2)}`
                  : "Coming soon";
                const detailsUrl = `/bands/${encodeURIComponent(String(band.bandId))}`;
                const bioUrl = `/bands/${encodeURIComponent(String(band.bandId))}/bio`;

                return (
                  <div key={band.bandId} className="band-card">
                    <Link to={detailsUrl}>
                      <div className="card-media">
                        {isSafeHttpUrl(band.bandPicture) && (
                          <img src={band.bandPicture} alt={band.bandName} />
                        )}
                      </div>
                    </Link>

                    <div className="card-body">
                      <span className="eyebrow">{band.genre}</span>
                      <h3>
                        <Link to={detailsUrl}>{band.bandName}</Link>
                      </h3>
                      <span className="price">{minPrice}</span>
                    </div>

                    <div className="card-actions">
                      <Link className="btn btn-outline" to={detailsUrl} style={{ flex: 1 }}>
                        View Vinyls
                      </Link>
                      <Link className="btn btn-primary" to={bioUrl}>
                        Learn More
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
