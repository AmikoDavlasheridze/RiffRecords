using RiffRecords.Domain.Entities.Order;
using RiffRecords.Domain.Enum;
using System;
using System.Collections.Generic;
using System.Text;

namespace RiffRecords.Application.Abstractions
{
    public interface IOrderRepository
    {
        Task AddAsync(Order order, CancellationToken ct = default);
        Task<Order?> GetByIdWithItemsAsync(int id, CancellationToken ct = default);
        Task<Order?> GetByIdReadOnlyAsync(int id, CancellationToken ct = default);
        Task<List<Order>> GetByUserIdAsync(int userId, CancellationToken ct = default);
        Task<List<Order>> GetAllAsync(OrderStatus? status = null, CancellationToken ct = default);
    }
}
