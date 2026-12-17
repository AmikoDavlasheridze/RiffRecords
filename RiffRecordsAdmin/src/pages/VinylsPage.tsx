import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { StockPill } from "../components/Pills";
import { SafeImage } from "../components/SafeImage";
import { StockAdjustmentBar } from "../components/StockAdjustmentBar";
import { useAdmin } from "../context/AdminContext";
import { LOW_STOCK_THRESHOLD } from "../types/models";
import { formatMoney } from "../utils/format";

export function VinylsPage() {
  const {
    bands,
    vinyls,
    setTopbarMeta,
    openCreateVinylModal,
    openEditVinylModal,
    promptDeleteVinyl,
  } = useAdmin();
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [bandFilter, setBandFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("");

  useEffect(() => {
    setTopbarMeta({
      title: "Vinyls & Stock",
      subtitle: "Add releases, adjust stock (+/-), or open tracklists",
    });
  }, [setTopbarMeta]);

  const sortedBands = useMemo(
    () => [...bands].sort((a, b) => a.bandName.localeCompare(b.bandName)),
    [bands]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return vinyls.filter((v) => {
      if (bandFilter && String(v.bandId) !== bandFilter) return false;
      if (stockFilter === "low" && v.stock > LOW_STOCK_THRESHOLD) return false;
      if (stockFilter === "out" && v.stock !== 0) return false;
      if (!term) return true;
      return (
        (v.albumTitle || "").toLowerCase().includes(term) ||
        (v.bandName || "").toLowerCase().includes(term)
      );
    });
  }, [vinyls, search, bandFilter, stockFilter]);

  return (
    <section className="view-section">
      <div className="toolbar">
        <div className="toolbar-controls">
          <input
            className="search-input"
            type="search"
            placeholder="Search album or band…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select-input"
            aria-label="Filter by band"
            value={bandFilter}
            onChange={(e) => setBandFilter(e.target.value)}
          >
            <option value="">All Bands</option>
            {sortedBands.map((band) => (
              <option key={band.bandId} value={String(band.bandId)}>
                {band.bandName}
              </option>
            ))}
          </select>
          <select
            className="select-input"
            aria-label="Filter by stock"
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
          >
            <option value="">All Stock Levels</option>
            <option value="low">Low Stock (≤ {LOW_STOCK_THRESHOLD})</option>
            <option value="out">Out of Stock (0)</option>
          </select>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => openCreateVinylModal(null)}
        >
          + New Vinyl
        </button>
      </div>

      <div className="panel">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Album</th>
                <th>Band</th>
                <th>Year</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Stock Adjustment</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td className="empty-state" colSpan={7}>
                    No vinyls match the current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((vinyl) => (
                  <tr key={vinyl.vinylId}>
                    <td>
                      <div className="vinyl-cell">
                        <SafeImage
                          url={vinyl.image}
                          alt={vinyl.albumTitle}
                          className="vinyl-thumb"
                        />
                        <div>
                          <button
                            type="button"
                            className="vinyl-link-btn"
                            onClick={() => navigate(`/vinyls/${vinyl.vinylId}`)}
                          >
                            {vinyl.albumTitle}
                          </button>
                          <div className="text-muted mono">ID #{vinyl.vinylId}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="crumb-btn"
                        onClick={() => navigate(`/bands/${vinyl.bandId}`)}
                      >
                        {vinyl.bandName}
                      </button>
                    </td>
                    <td className="mono text-muted">{vinyl.releaseYear}</td>
                    <td className="mono text-gold">{formatMoney(vinyl.price)}</td>
                    <td>
                      <StockPill stock={vinyl.stock} />
                    </td>
                    <td>
                      <StockAdjustmentBar vinyl={vinyl} />
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => navigate(`/vinyls/${vinyl.vinylId}`)}
                        >
                          Tracks
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => void openEditVinylModal(vinyl.vinylId)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-xs"
                          onClick={() => promptDeleteVinyl(vinyl)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
