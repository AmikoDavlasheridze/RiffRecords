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

        public void SetDetails(string? description, string? label, int? runtimeSeconds)
        {
            var trimmedDescription = string.IsNullOrWhiteSpace(description) ? null : description.Trim();
            if (trimmedDescription?.Length > 1000)
                throw new DomainValidationException("Description Can Not Exceed 1000 Characters");

            var trimmedLabel = string.IsNullOrWhiteSpace(label) ? null : label.Trim();
            if (trimmedLabel?.Length > 100)
                throw new DomainValidationException("Label cannot exceed 100 characters");

            if (runtimeSeconds is <= 0)
                throw new DomainValidationException("Runtime must be positive");

            Description = trimmedDescription;
            Label = trimmedLabel;
            RuntimeSeconds = runtimeSeconds;
        }

        public void AddTrack(int trackNumber, string name, int? durationSeconds, bool isFamous)
        {
            if (trackNumber <= 0)
                throw new DomainValidationException("Track number must be positive");

            if (string.IsNullOrWhiteSpace(name))
                throw new DomainValidationException("Track name cannot be blank");

            var trimmedName = name.Trim();
            if (trimmedName.Length > 100)
                throw new DomainValidationException("Track name cannot exceed 100 characters");

            if (durationSeconds is <= 0)
                throw new DomainValidationException("Track duration must be positive");

            if(_tracks.Any(t =>  t.TrackNumber == trackNumber))
                throw new ConflictException($"Track number {trackNumber} already exists on this album");

            if (isFamous && _tracks.Any(t => t.IsFamous))
                throw new ConflictException("An album can only have one famous track");

            _tracks.Add(new Track
            {
                TrackNumber = trackNumber,
                TrackName = trimmedName,
                DurationSeconds = durationSeconds,
                IsFamous = isFamous
            });
        }

        public void DecreaseStock(int quantity)
        {
            if (quantity <= 0)
                throw new DomainValidationException("Quantity Must Be Positive");
            if (quantity > Stock)
                throw new ConflictException("Not Enough Stock");

            Stock -= quantity;
        }

        public void IncreaseStock(int quantity)
        {
            if (quantity <= 0)
                throw new DomainValidationException("Quantity must be positive");
            Stock += quantity;
        }

        

        public Vinyl(string albumTitle, decimal price, int releaseYear, string image, int bandId, int stock)
        {
            if (string.IsNullOrWhiteSpace(albumTitle))           
                throw new DomainValidationException("Album title cannot be blank");

            var trimmedTitle = albumTitle.Trim();                
            if (trimmedTitle.Length > 200)                       
                throw new DomainValidationException("Album title cannot exceed 200 characters");

            if (string.IsNullOrWhiteSpace(image))                
                throw new DomainValidationException("Image cannot be blank");

            if (stock < 0)
                throw new DomainValidationException("Quantity must be positive");

            if (price < 0)
                throw new DomainValidationException("Price must be positive.");

            this.Stock = stock;
            ReleaseYear = releaseYear;
            Image = image.Trim();
            BandId = bandId;
            Price = price;
            AlbumTitle = trimmedTitle;
        }
    }
}
