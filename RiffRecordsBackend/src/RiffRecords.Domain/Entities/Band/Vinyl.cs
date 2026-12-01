using System;
using System.Collections.Generic;
using System.Text;

namespace RiffRecords.Domain.Entities.Band
{
    public class Vinyl
    {
        public int VinylId { get; set; }
        public string AlbumTitle { get; set; } = string.Empty;
        public decimal Price { get; set; }
        public int ReleaseYear { get; set; }
        public string Image { get; set; } = string.Empty;
        public int Stock { get; private set; }
        public string? Description { get; set; }
        public string? Label { get; set; }
        public int? RuntimeSeconds { get; set; }

        // Concurrency token: two orders taking the last copy at once -> the second save fails (409).
        public byte[] RowVersion { get; private set; } = [];

        public int BandId { get; set; }
        public Band Band { get; set; }
        public ICollection<Track> Tracks { get; set; } = new List<Track>();

        public void AddTrack(int trackNumber, string name, int? durationSeconds, bool isFamous)
        {
            if (isFamous && Tracks.Any(t => t.IsFamous))
                throw new InvalidOperationException("An album can only have one famous track");

            Tracks.Add(new Track
            {
                TrackNumber = trackNumber,
                TrackName = name,
                DurationSeconds = durationSeconds,
                IsFamous = isFamous
            });
        }

        public void DecreaseStock(int quantity)
        {
            if (quantity <= 0)
                throw new ArgumentException("Quantity Must Be Positive");
            if (quantity > Stock)
                throw new InvalidOperationException("Not Enough Stock");

            Stock -= quantity;
        }

        public void IncreaseStock(int quantity)
        {
            if (quantity <= 0)
                throw new ArgumentException("Quantity must be positive");
            Stock += quantity;
        }

        public Vinyl(string albumTitle, decimal price, int releaseYear, string image, int bandId, int Stock)
        {
            if (Stock < 0)
                throw new ArgumentException("Quantity must be positive");

            if (price < 0)
                throw new ArgumentException("Price must be positive.");

            this.Stock = Stock;
            ReleaseYear = releaseYear;
            Image = image;
            BandId = bandId;
            Price = price;
            AlbumTitle = albumTitle;
        }
    }
}
