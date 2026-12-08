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
        string AlbumTitle,
        decimal Price,
        int ReleaseYear,
        string Image,
        int BandId,
        int InitialStock,
        string? Description = null,
        string? Label = null,
        int? RuntimeSeconds = null
    );

    public record UpdateVinylDto(
        string AlbumTitle,
        decimal Price,
        int ReleaseYear,
        string Image,
        string? Description = null,
        string? Label = null,
        int? RuntimeSeconds = null
    );

    public record AdminTrackDto(
        int Id,
        int TrackNumber,
        string Name,
        int? DurationSeconds,
        bool IsFamous
    );

    public record UpsertTrackDto(
        int TrackNumber,
        string Name,
        int? DurationSeconds = null,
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