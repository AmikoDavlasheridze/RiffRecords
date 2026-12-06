using RiffRecords.Application.Dtos;
using RiffRecords.Domain.Enum;

namespace RiffRecords.Application.Abstractions.serviceAbstractions
{
    public interface IOrderService
    {
        Task<OrderDto> PlaceOrderAsync(int userId, CreateOrderDto dto, CancellationToken ct = default);
        Task<List<OrderDto>> GetMyOrdersAsync(int userId, CancellationToken ct = default);
        Task<OrderDto> GetOrderByIdAsync(int orderId, int userId, bool isAdmin, CancellationToken ct = default);
        Task<List<OrderDto>> GetAllOrdersAsync(OrderStatus? status = null, CancellationToken ct = default);
        Task CancelAsync(int orderId, int userId, bool isAdmin, CancellationToken ct = default);
        Task ShipAsync(int orderId, CancellationToken ct = default);
        Task MarkDeliveredAsync(int orderId, CancellationToken ct = default);
    }
}
