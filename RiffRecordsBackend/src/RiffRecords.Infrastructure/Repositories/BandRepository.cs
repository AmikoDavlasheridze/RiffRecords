using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Query.Internal;
using RiffRecords.Application.Abstractions;
using RiffRecords.Domain.Entities.Band;
using RiffRecords.Infrastructure.Persistence;
using System;
using System.Collections.Generic;
using System.Text;

namespace RiffRecords.Infrastructure.Repositories
{
    public class BandRepository : IBandRepository
    {
        private readonly AppDbContext _context;

        public BandRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task AddAsync(Band band)
        {
            await _context.Bands.AddAsync(band);
        }

        public void Delete(Band band)
        {
            _context.Bands.Remove(band);
        }

        public async Task<List<Band>> GetAllBandsAsync()
        {
            return await _context.Bands
                .ToListAsync();
        }

        public async Task<Band?> GetBandByIdAsync(int id)
        {
            return await _context.Bands
                .FirstOrDefaultAsync(b => b.BandId == id);
        }

        public async Task<Band?> GetBandForUpdateAsync(int id)
        {
            return await _context.Bands
                .Include(b => b.Bio)
                .Include(b => b.Achievements)
                .FirstOrDefaultAsync(b => b.BandId == id);
        }

        // Read-only: bio, achievements, vinyls and their tracks, one query per collection.
        public async Task<Band?> GetBandWithDetailsAsync(int id)
        {
            return await _context.Bands
                .AsNoTracking()
                .AsSplitQuery()
                .Include(b => b.Bio)
                .Include(b => b.Achievements)
                .Include(b => b.Vinyls)
                    .ThenInclude(v => v.Tracks)
                .FirstOrDefaultAsync(b => b.BandId == id);
        }

        public Task<bool> HasOrderedVinylsAsync(int bandId, CancellationToken ct = default)
        {
            return _context.OrderItems
                .Join(_context.Vinyls, oi => oi.VinylId, v => v.VinylId, (oi, v) => v.BandId)
                .AnyAsync(id => id == bandId, ct);
        }

        public Task<bool> SlugExistsAsync(string slug, int? excludeBandId = null) =>
            _context.Bands.AnyAsync(b => b.Slug == slug && b.BandId != excludeBandId);
        

        public void Update(Band band)
        {
            _context.Bands.Update(band);
        }
    }
}
