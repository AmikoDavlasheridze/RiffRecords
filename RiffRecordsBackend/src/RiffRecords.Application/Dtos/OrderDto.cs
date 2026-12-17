using System.ComponentModel.DataAnnotations;

namespace RiffRecords.Application.Dtos
{
    public record CreateOrderItemDto(
        [property: Range(1, int.MaxValue)] int VinylId,
        [property: Range(1, 100)] int Quantity
    );

    public record CreateOrderDto(
        [property: Required, MaxLength(100)] string FullName,
        [property: Required, MaxLength(200)] string Address,
        [property: Required, MaxLength(100)] string City,
        [property: Required, MaxLength(30)] string Phone,
        [property: Required, MinLength(1)] List<CreateOrderItemDto> Items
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
