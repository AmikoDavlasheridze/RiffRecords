using System.ComponentModel.DataAnnotations;

namespace RiffRecords.Application.Dtos
{
    public record BandDto(
        int BandId,
        string BandName,
        string BandPicture,
        string Genre,
        string Slug
    );

    // A vinyl as shown inside its band's details: no BandId/BandName, plus album info and tracklist.
    public record BandVinylDto(
        int VinylId,
        string AlbumTitle,
        decimal Price,
        int ReleaseYear,
        string Image,
        int Stock,
        string? Description,
        string? Label,
        int? RuntimeSeconds,
        List<TrackDto> Tracks
    );

    // Everything a single band page needs, returned by GET api/band/{id}.
    public record BandDetailsDto(
        int BandId,
        string BandName,
        string BandPicture,
        string Genre,
        string Slug,
        string? Bio,
        string? History,
        List<string> Achievements,
        List<BandVinylDto> Vinyls
    );

    public record CreateBandDto(
    [property: Required, MaxLength(100)] string Genre,
    [property: Required, MaxLength(256)] string BandName,
    [property: Required, MaxLength(2048)] string BandPicture,
    [property: MaxLength(2000)] string? Bio = null,
    [property: MaxLength(20000)] string? History = null,
    List<string>? Achievements = null
    );
}
