using RiffRecords.Domain.Entities.Band;

namespace RiffRecords.Application.Abstractions
{
    public interface IVinylRepository
    {
        Task<Vinyl?> GetByIdAsync(int id);
        Task<List<Vinyl>> GetByIdsAsync(IEnumerable<int> ids, CancellationToken ct = default); 
        Task<List<Vinyl>> GetByBandIdAsync(int bandId);
        Task<List<Vinyl>> GetAllAsync();
        Task<Vinyl?> GetByIdWithTracksAsync(int id, CancellationToken ct = default);
        Task<bool> HasBeenOrderedAsync(int vinylId, CancellationToken ct = default);
        Task AddAsync(Vinyl vinyl);
        void Update(Vinyl vinyl);
        void Delete(Vinyl vinyl);

    }
}
