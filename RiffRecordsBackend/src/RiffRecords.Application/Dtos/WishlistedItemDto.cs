using System.ComponentModel.DataAnnotations;

namespace RiffRecords.Application.Dtos
{
    public record WishlistedItemDto(int Id, int UserId, int VinylId);
    public record AddWishlistItemDto(
    [property: Range(1, int.MaxValue)] int VinylId
);
}
