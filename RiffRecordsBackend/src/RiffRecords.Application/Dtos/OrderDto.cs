using System;
using System.Collections.Generic;
using System.Text;

namespace RiffRecords.Application.Dtos
{
    // Client sends ONLY vinylId + quantity; price and title always come from the database.
    public record CreateOrderItemDto(
        int VinylId,
        int Quantity
    );

    public record CreateOrderDto(
        string FullName,
        string Address,
        string City,
        string Phone,
        List<CreateOrderItemDto> Items
    );

    public record OrderItemDto(
        int VinylId,
        string AlbumTitle,
        decimal UnitPrice,
        int Quantity,
        decimal LineTotal
    );

    public record OrderDto(
        int Id,
        int UserId,
        string Status,
        string FullName,
        string Address,
        string City,
        string Phone,
        decimal Total,
        DateTime PlacedAt,
        DateTime? ShippedAt,
        DateTime? DeliveredAt,
        DateTime? CancelledAt,
        List<OrderItemDto> Items
    );
}
