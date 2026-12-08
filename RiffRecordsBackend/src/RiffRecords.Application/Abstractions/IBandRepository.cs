using System.Collections.Generic;
using System.Threading.Tasks;
using RiffRecords.Domain.Entities.Band;

namespace RiffRecords.Application.Abstractions
{
    public interface IBandRepository
    {
        Task<Band?> GetBandByIdAsync(int id);
        Task<Band?> GetBandWithDetailsAsync(int id);
        Task<bool> SlugExistsAsync(string slug, int? excludeBandId = null);
        Task<List<Band>> GetAllBandsAsync();
        Task<bool> HasOrderedVinylsAsync(int bandId, CancellationToken ct = default);
        Task<Band?> GetBandForUpdateAsync(int id);
        Task AddAsync(Band band);
        void Update(Band band);
        void Delete(Band band);
    }
}