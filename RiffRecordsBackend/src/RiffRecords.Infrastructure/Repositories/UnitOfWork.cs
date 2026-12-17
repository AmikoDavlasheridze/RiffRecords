using RiffRecords.Application.Abstractions;
using RiffRecords.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using RiffRecords.Domain.Exceptions;

namespace RiffRecords.Infrastructure.Repositories
{
    public class UnitOfWork : IUnitOfWork
    {
        private readonly AppDbContext _context;

        public UnitOfWork(AppDbContext context)
        {
            _context = context;
        }

        public async Task ExecuteInTransactionAsync(Func<CancellationToken, Task> action, CancellationToken ct = default)
        {
            var strategy = _context.Database.CreateExecutionStrategy();
            await strategy.ExecuteAsync(async () =>
            {
                await using var transaction = await _context.Database.BeginTransactionAsync(ct);
                try
                {
                    await action(ct);
                    await transaction.CommitAsync(ct);
                }
                catch
                {
                    await transaction.RollbackAsync(ct);
                    throw;
                }
            });
        }

        public async Task<int> SaveChangesAsync(CancellationToken ct = default)
        {
            try
            {
                return await _context.SaveChangesAsync(ct);
            }
            catch(DbUpdateConcurrencyException ex)
            {
                throw new ConcurrencyException(
                    "The record was modified by another request. Please review and try again.",
                    ex);
            }
        }
    }
}
