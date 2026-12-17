using System.ComponentModel.DataAnnotations;

namespace RiffRecords.Application.Dtos
{
    public record VinylDto(
        int VinylId,
        string AlbumTitle,
        decimal Price,
        int ReleaseYear,
        string Image,
        int Stock,
        int BandId,
        string BandName
    );

    public record CreateVinylDto(
        [property: Required, MaxLength(200)] string AlbumTitle,
        [property: Range(0, 100000)] decimal Price,
        [property: Range(1900, 2100)] int ReleaseYear,
        [property: Required, MaxLength(2048)] string Image,
        [property: Range(1, int.MaxValue)] int BandId,
        [property: Range(0, 100000)] int InitialStock,
        [property: MaxLength(1000)] string? Description = null,
        [property: MaxLength(100)] string? Label = null,
        [property: Range(1, 36000)] int? RuntimeSeconds = null
    );

    public record UpdateVinylDto(
        [property: Required, MaxLength(200)] string AlbumTitle,
        [property: Range(0, 100000)] decimal Price,
        [property: Range(1900, 2100)] int ReleaseYear,
        [property: Required, MaxLength(2048)] string Image,
        [property: MaxLength(1000)] string? Description = null,
        [property: MaxLength(100)] string? Label = null,
        [property: Range(1, 36000)] int? RuntimeSeconds = null
    );

    public record AdminTrackDto(
        int Id,
        int TrackNumber,
        string Name,
        int? DurationSeconds,
        bool IsFamous
    );

    public record UpsertTrackDto(
        [property: Range(1, 999)] int TrackNumber,
        [property: Required, MaxLength(100)] string Name,
        [property: Range(1, 36000)] int? DurationSeconds = null,
        bool IsFamous = false
    );

    public record VinylDetailsDto(
        int VinylId,
        string AlbumTitle,
        decimal Price,
        int ReleaseYear,
        string Image,
        int Stock,
        int BandId,
        string BandName,
        string? Description,
        string? Label,
        int? RuntimeSeconds,
        List<AdminTrackDto> Tracks
    );
}