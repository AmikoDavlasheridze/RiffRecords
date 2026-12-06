using Microsoft.EntityFrameworkCore;
using RiffRecords.Application.Abstractions;
using RiffRecords.Domain.Entities.Order;
using RiffRecords.Domain.Enum;
using RiffRecords.Infrastructure.Persistence;

namespace RiffRecords.Infrastructure.Repositories
{
    public class OrderRepository : IOrderRepository
    {
        private readonly AppDbContext _context;

        public OrderRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task AddAsync(Order order, CancellationToken ct = default)
        {
            await _context.Orders.AddAsync(order, ct);
        }

        public async Task<List<Order>> GetAllAsync(OrderStatus? status = null, CancellationToken ct = default)
        {
            IQueryable<Order> query = _context.Orders
                .AsNoTracking()
                .Include(o => o.Items);

            if (status.HasValue)
                query = query.Where(o => o.Status == status.Value);

            return await query
                .OrderByDescending(o => o.PlacedAt)
                .ToListAsync(ct);
        }

        public async Task<Order?> GetByIdReadOnlyAsync(int id, CancellationToken ct = default)
        {
            return await _context.Orders
                .AsNoTracking()
                .Include(o => o.Items)
                .FirstOrDefaultAsync(o => o.Id == id, ct);
        }

        public async Task<Order?> GetByIdWithItemsAsync(int id, CancellationToken ct = default)
        {
            return await _context.Orders
                .Include(o => o.Items)
                .FirstOrDefaultAsync(o => o.Id == id, ct);
        }

        public async Task<List<Order>> GetByUserIdAsync(int userId, CancellationToken ct = default)
        {
            return await _context.Orders
                .AsNoTracking()
                .Include(o => o.Items)
                .Where(o => o.UserId == userId)
                .OrderByDescending(o => o.PlacedAt)
                .ToListAsync(ct);
        }
    }
}
