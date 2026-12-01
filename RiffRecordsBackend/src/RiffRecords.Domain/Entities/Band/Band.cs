using System.Collections.Generic;
using RiffRecords.Domain.Exceptions;       

namespace RiffRecords.Domain.Entities.Band
{
    public class Band
    {
        public int BandId { get; private set; }             
        public string BandName { get; private set; } = string.Empty;
        public string Slug { get; private set; } = string.Empty;
        public string Genre { get; private set; } = string.Empty;
        public string BandPicture { get; private set; } = string.Empty;

        public ICollection<Vinyl> Vinyls { get; set; } = new List<Vinyl>();
        public ICollection<Achievement> Achievements { get; set; } = new List<Achievement>();
        public Bio? Bio { get; set; }                          

        private Band() { }

        public Band(string genre, string bandName, string bandPicture)
        {
            UpdateDetails(bandName, genre, bandPicture);
        }       

        private static string GenerateSlug(string bandName)
        {
            return bandName.ToLowerInvariant().Replace(" ", "-");
        }

        public void UpdateDetails(string bandName, string genre, string bandPicture)
        {
            if (string.IsNullOrWhiteSpace(bandName))           
                throw new DomainValidationException("Name cannot be blank");     

            var trimmedName = bandName.Trim();                   
            if (trimmedName.Length > 256)                       
                throw new DomainValidationException("Name cannot exceed 256 characters");

            if (string.IsNullOrWhiteSpace(genre))                
                throw new DomainValidationException("Genre cannot be blank");     

            var trimmedGenre = genre.Trim();                     
            if (trimmedGenre.Length > 100)                      
                throw new DomainValidationException("Genre cannot exceed 100 characters");

            if (string.IsNullOrWhiteSpace(bandPicture))         
                throw new DomainValidationException("Picture cannot be blank");   

            BandName = trimmedName;                              
            BandPicture = bandPicture.Trim();                   
            Genre = trimmedGenre;                               
            Slug = GenerateSlug(trimmedName);                    
        }
    }
}