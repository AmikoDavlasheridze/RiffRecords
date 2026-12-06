using Microsoft.Extensions.Logging;
using RiffRecords.Application.Abstractions;
using RiffRecords.Application.Abstractions.serviceAbstractions;
using RiffRecords.Application.Dtos;
using RiffRecords.Domain.Entities.Order;
using RiffRecords.Domain.Enum;
using RiffRecords.Domain.Exceptions;

namespace RiffRecords.Application.Services
{
    public class OrderService : IOrderService
    {
        private readonly IOrderRepository _orderRepository;
        private readonly IVinylRepository _vinylRepository;
        private readonly IUnitOfWork _unitOfWork;
        private readonly ILogger<OrderService> _logger;

        public OrderService(
            IOrderRepository orderRepository,
            IVinylRepository vinylRepository,
            IUnitOfWork unitOfWork,
            ILogger<OrderService> logger)
        {
            _orderRepository = orderRepository;
            _vinylRepository = vinylRepository;
            _unitOfWork = unitOfWork;
            _logger = logger;
        }

        public async Task<OrderDto> PlaceOrderAsync(int userId, CreateOrderDto dto, CancellationToken ct = default)
        {
            if (dto.Items is null || dto.Items.Count == 0)
                throw new DomainValidationException("Order must contain at least one item");

            foreach (var item in dto.Items)
            {
                if (item.VinylId <= 0)
                    throw new DomainValidationException("Vinyl is required");

                if (item.Quantity <= 0)
                    throw new DomainValidationException("Quantity must be positive");
            }

            var requestedIds = dto.Items.Select(i => i.VinylId).Distinct().ToList();
            var vinyls = await _vinylRepository.GetByIdsAsync(requestedIds, ct);
            var vinylsById = vinyls.ToDictionary(v => v.VinylId);

            foreach (var id in requestedIds)
            {
                if (!vinylsById.ContainsKey(id))
                    throw new NotFoundException($"Vinyl {id} was not found");
            }

            var order = new Order(userId, dto.FullName, dto.Address, dto.City, dto.Phone);

            foreach (var item in dto.Items)
                order.AddItem(vinylsById[item.VinylId], item.Quantity);

            await _orderRepository.AddAsync(order, ct);
            await _unitOfWork.SaveChangesAsync(ct);

            _logger.LogInformation(
                "Order {OrderId} placed by user {UserId} with {ItemCount} line(s), total {Total}",
                order.Id, userId, order.Items.Count, order.Total);

            return ToDto(order);
        }

        public async Task<List<OrderDto>> GetMyOrdersAsync(int userId, CancellationToken ct = default)
        {
            var orders = await _orderRepository.GetByUserIdAsync(userId, ct);
            return orders.Select(ToDto).ToList();
        }

        public async Task<OrderDto> GetOrderByIdAsync(int orderId, int userId, bool isAdmin, CancellationToken ct = default)
        {
            var order = await _orderRepository.GetByIdReadOnlyAsync(orderId, ct);

            if (order is null || (!isAdmin && order.UserId != userId))
                throw new NotFoundException($"Order {orderId} was not found");

            return ToDto(order);
        }

        public async Task<List<OrderDto>> GetAllOrdersAsync(OrderStatus? status = null, CancellationToken ct = default)
        {
            var orders = await _orderRepository.GetAllAsync(status, ct);
            return orders.Select(ToDto).ToList();
        }

        public async Task CancelAsync(int orderId, int userId, bool isAdmin, CancellationToken ct = default)
        {
            var order = await _orderRepository.GetByIdWithItemsAsync(orderId, ct);

            if (order is null || (!isAdmin && order.UserId != userId))
                throw new NotFoundException($"Order {orderId} was not found");

            order.Cancel(byAdmin: isAdmin);

            var vinylIds = order.Items.Select(i => i.VinylId).ToList();
            var vinyls = await _vinylRepository.GetByIdsAsync(vinylIds, ct);
            var vinylsById = vinyls.ToDictionary(v => v.VinylId);

            foreach (var item in order.Items)
                vinylsById[item.VinylId].IncreaseStock(item.Quantity);

            await _unitOfWork.SaveChangesAsync(ct);

            _logger.LogInformation(
                "Order {OrderId} cancelled by {Actor} (user {UserId}); restored stock for {ItemCount} line(s)",
                order.Id, isAdmin ? "admin" : "customer", userId, order.Items.Count);
        }

        public async Task ShipAsync(int orderId, CancellationToken ct = default)
        {
            var order = await _orderRepository.GetByIdWithItemsAsync(orderId, ct);
            if (order is null)
                throw new NotFoundException($"Order {orderId} was not found");

            order.Ship();
            await _unitOfWork.SaveChangesAsync(ct);

            _logger.LogInformation("Order {OrderId} shipped", order.Id);
        }

        public async Task MarkDeliveredAsync(int orderId, CancellationToken ct = default)
        {
            var order = await _orderRepository.GetByIdWithItemsAsync(orderId, ct);
            if (order is null)
                throw new NotFoundException($"Order {orderId} was not found");

            order.MarkDelivered();
            await _unitOfWork.SaveChangesAsync(ct);

            _logger.LogInformation("Order {OrderId} marked delivered", order.Id);
        }

        private static OrderDto ToDto(Order order) => new(
            order.Id,
            order.UserId,
            order.Status.ToString(),
            order.FullName,
            order.Address,
            order.City,
            order.Phone,
            order.Total,
            order.PlacedAt,
            order.ShippedAt,
            order.DeliveredAt,
            order.CancelledAt,
            order.Items.Select(i => new OrderItemDto(
                i.VinylId,
                i.AlbumTitle,
                i.UnitPrice,
                i.Quantity,
                i.LineTotal)).ToList()
        );
    }
}
