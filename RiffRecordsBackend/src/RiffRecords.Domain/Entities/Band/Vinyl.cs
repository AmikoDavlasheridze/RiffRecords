using RiffRecords.Domain.Exceptions;

namespace RiffRecords.Domain.Entities.Band
{
    public class Vinyl
    {
        private readonly List<Track> _tracks = [];

        public int VinylId { get; private set; }
        public string AlbumTitle { get; private set; } = string.Empty;
        public decimal Price { get; private set; }
        public int ReleaseYear { get; private set; }
        public string Image { get; private set; } = string.Empty;
        public int Stock { get; private set; }
        public string? Description { get; private set; }
        public string? Label { get; private set; }
        public int? RuntimeSeconds { get; private set; }

        // Concurrency token: two orders taking the last copy at once -> the second save fails (409).
        public byte[] RowVersion { get; private set; } = [];

        public int BandId { get; private set; }
        public Band Band { get; private set; } = null!;
        public IReadOnlyCollection<Track> Tracks => _tracks.AsReadOnly();

        private Vinyl() { }

        public Vinyl(string albumTitle, decimal price, int releaseYear, string image, int bandId, int stock)
        {
            if (stock < 0)
                throw new DomainValidationException("Stock cannot be negative");

            Update(albumTitle, price, releaseYear, image);
            Stock = stock;
            BandId = bandId;
        }

        public void Update(string albumTitle, decimal price, int releaseYear, string image)
        {
            if (string.IsNullOrWhiteSpace(albumTitle))
                throw new DomainValidationException("Album title cannot be blank");

            var trimmedTitle = albumTitle.Trim();
            if (trimmedTitle.Length > 200)
                throw new DomainValidationException("Album title cannot exceed 200 characters");

            if (string.IsNullOrWhiteSpace(image))
                throw new DomainValidationException("Image cannot be blank");

            if (price < 0)
                throw new DomainValidationException("Price cannot be negative");

            AlbumTitle = trimmedTitle;
            Price = price;
            ReleaseYear = releaseYear;
            Image = image.Trim();
        }

        public void SetDetails(string? description, string? label, int? runtimeSeconds)
        {
            var trimmedDescription = string.IsNullOrWhiteSpace(description) ? null : description.Trim();
            if (trimmedDescription?.Length > 1000)
                throw new DomainValidationException("Description cannot exceed 1000 characters");

            var trimmedLabel = string.IsNullOrWhiteSpace(label) ? null : label.Trim();
            if (trimmedLabel?.Length > 100)
                throw new DomainValidationException("Label cannot exceed 100 characters");

            if (runtimeSeconds is <= 0)
                throw new DomainValidationException("Runtime must be positive");

            Description = trimmedDescription;
            Label = trimmedLabel;
            RuntimeSeconds = runtimeSeconds;
        }

        public Track AddTrack(int trackNumber, string name, int? durationSeconds, bool isFamous)
        {
            if (_tracks.Any(t => t.TrackNumber == trackNumber))
                throw new ConflictException($"Track number {trackNumber} already exists on this album");

            if (isFamous && _tracks.Any(t => t.IsFamous))
                throw new ConflictException("An album can only have one famous track");

            var track = new Track(trackNumber, name, durationSeconds, isFamous);
            _tracks.Add(track);
            return track;
        }

        public void UpdateTrack(int trackId, int trackNumber, string name, int? durationSeconds)
        {
            var track = _tracks.FirstOrDefault(t => t.Id == trackId)
                ?? throw new NotFoundException($"Track {trackId} was not found on this album");

            if (_tracks.Any(t => t.Id != trackId && t.TrackNumber == trackNumber))
                throw new ConflictException($"Track number {trackNumber} already exists on this album");

            track.Update(trackNumber, name, durationSeconds);
        }

        public void RemoveTrack(int trackId)
        {
            var track = _tracks.FirstOrDefault(t => t.Id == trackId)
                ?? throw new NotFoundException($"Track {trackId} was not found on this album");

            _tracks.Remove(track);
        }

        public bool IsTrackFamous(int trackId)
        {
            var track = _tracks.FirstOrDefault(t => t.Id == trackId)
                ?? throw new NotFoundException($"Track {trackId} was not found on this album");

            return track.IsFamous;
        }

        public bool ClearFamousTrack()
        {
            var existing = _tracks.FirstOrDefault(t => t.IsFamous);
            if (existing is null)
                return false;

            existing.SetFamous(false);
            return true;
        }

        public void MarkTrackAsFamous(int trackId)
        {
            var track = _tracks.FirstOrDefault(t => t.Id == trackId)
                ?? throw new NotFoundException($"Track {trackId} was not found on this album");

            if (_tracks.Any(t => t.Id != trackId && t.IsFamous))
                throw new ConflictException("An album can only have one famous track");

            track.SetFamous(true);
        }

        public void DecreaseStock(int quantity)
        {
            if (quantity <= 0)
                throw new DomainValidationException("Quantity must be positive");
            if (quantity > Stock)
                throw new ConflictException("Not enough stock");

            Stock -= quantity;
        }

        public void IncreaseStock(int quantity)
        {
            if (quantity <= 0)
                throw new DomainValidationException("Quantity must be positive");

            Stock += quantity;
        }
    }
}