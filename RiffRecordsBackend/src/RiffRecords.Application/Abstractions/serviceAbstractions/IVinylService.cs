using RiffRecords.Application.Dtos;

namespace RiffRecords.Application.Abstractions.serviceAbstractions
{
    public interface IVinylService
    {
        Task<VinylDto?> GetByIdAsync(int id);
        Task<VinylDetailsDto?> GetDetailsByIdAsync(int id, CancellationToken ct = default);
        Task<List<VinylDto>> GetAllAsync();
        Task<VinylDto> CreateAsync(CreateVinylDto dto);
        Task UpdateAsync(int vinylId, UpdateVinylDto dto, CancellationToken ct = default);
        Task DeleteAsync(int vinylId, CancellationToken ct = default);
        Task DecreaseStockAsync(int vinylId, int quantity);
        Task IncreaseStockAsync(int vinylId, int quantity);
        Task<AdminTrackDto> AddTrackAsync(int vinylId, UpsertTrackDto dto, CancellationToken ct = default);
        Task UpdateTrackAsync(int vinylId, int trackId, UpsertTrackDto dto, CancellationToken ct = default);
        Task DeleteTrackAsync(int vinylId, int trackId, CancellationToken ct = default);
        Task SetFamousTrackAsync(int vinylId, int trackId, CancellationToken ct = default);
    }
}