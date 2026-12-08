using RiffRecords.Domain.Exceptions;

namespace RiffRecords.Domain.Entities.Band
{
    public class Track
    {
        public int Id { get; private set; }
        public string TrackName { get; private set; } = string.Empty;
        public int TrackNumber { get; private set; }
        public int? DurationSeconds { get; private set; }
        public bool IsFamous { get; private set; }

        public int VinylId { get; private set; }
        public Vinyl Vinyl { get; private set; } = null!;

        private Track() { }

        internal Track(int trackNumber, string trackName, int? durationSeconds, bool isFamous)
        {
            Update(trackNumber, trackName, durationSeconds);
            IsFamous = isFamous;
        }

        internal void Update(int trackNumber, string trackName, int? durationSeconds)
        {
            if (trackNumber <= 0)
                throw new DomainValidationException("Track number must be positive");

            if (string.IsNullOrWhiteSpace(trackName))
                throw new DomainValidationException("Track name cannot be blank");

            var trimmedName = trackName.Trim();
            if (trimmedName.Length > 100)
                throw new DomainValidationException("Track name cannot exceed 100 characters");

            if (durationSeconds is <= 0)
                throw new DomainValidationException("Track duration must be positive");

            TrackNumber = trackNumber;
            TrackName = trimmedName;
            DurationSeconds = durationSeconds;
        }

        internal void SetFamous(bool isFamous)
        {
            IsFamous = isFamous;
        }
    }
}