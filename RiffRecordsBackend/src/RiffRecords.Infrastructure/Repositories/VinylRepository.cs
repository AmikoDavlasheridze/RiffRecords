using Microsoft.EntityFrameworkCore;
using RiffRecords.Application.Abstractions;
using RiffRecords.Domain.Entities.Band;
using RiffRecords.Infrastructure.Persistence;

namespace RiffRecords.Infrastructure.Repositories
{
    public class VinylRepository : IVinylRepository
    {
        private readonly AppDbContext _context;

        public VinylRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task AddAsync(Vinyl vinyl)
        {
            await _context.Vinyls.AddAsync(vinyl);
        }

        public void Delete(Vinyl vinyl)
        {
             _context.Vinyls.Remove(vinyl);
        }

        public async Task<List<Vinyl>> GetAllAsync()
        {
            return await _context.Vinyls
                .Include(v => v.Band)
                .ToListAsync();
        }

        public async Task<List<Vinyl>> GetByBandIdAsync(int bandId)
        {
            return await _context.Vinyls
                .Include(v => v.Band)
                .Where(v => v.BandId == bandId)
                .ToListAsync();

        }

        public async Task<Vinyl?> GetByIdAsync(int id)
        {
            return await _context.Vinyls
                .Include(v => v.Band)
                .FirstOrDefaultAsync(v => v.VinylId == id);
        }

        public async Task<List<Vinyl>> GetByIdsAsync(IEnumerable<int> ids, CancellationToken ct = default)
        {
            var idList = ids.Distinct().ToList();
            if (idList.Count == 0)
                return [];

            return await _context.Vinyls
                .Where(v => idList.Contains(v.VinylId))
                .ToListAsync(ct);
        }

        public async Task<Vinyl?> GetByIdWithTracksAsync(int id, CancellationToken ct = default)
        {
            return await _context.Vinyls
                .Include(v => v.Band)
                .Include(v => v.Tracks)
                .FirstOrDefaultAsync(v => v.VinylId == id, ct);
        }

        public Task<bool> HasBeenOrderedAsync(int vinylId, CancellationToken ct = default)
        {
            return _context.OrderItems.AnyAsync(i => i.VinylId == vinylId, ct);
        }

        public void Update(Vinyl vinyl)
        {
            _context.Vinyls.Update(vinyl);
        }
    }
}
