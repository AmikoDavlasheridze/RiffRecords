using RiffRecords.Application.Abstractions;
using RiffRecords.Application.Abstractions.serviceAbstractions;
using RiffRecords.Application.Dtos;
using RiffRecords.Domain.Entities.Band;
using RiffRecords.Domain.Exceptions;

namespace RiffRecords.Application.Services
{
    internal class VinylService : IVinylService
    {
        private readonly IVinylRepository _vinylRepository;
        private readonly IUnitOfWork _unitOfWork;
        private readonly IBandRepository _bandRepository;

        public VinylService(IVinylRepository vinylRepository, IUnitOfWork unitOfWork, IBandRepository bandRepository)
        {
            _vinylRepository = vinylRepository;
            _unitOfWork = unitOfWork;
            _bandRepository = bandRepository;
        }

        public async Task<VinylDto> CreateAsync(CreateVinylDto dto)
        {
            var band = await _bandRepository.GetBandByIdAsync(dto.BandId); 
            if (band == null)                                              
                throw new NotFoundException($"Band with id {dto.BandId} was not found");


            var vinyl = new Vinyl(
                dto.AlbumTitle,
                dto.Price,
                dto.ReleaseYear,
                dto.Image,
                dto.BandId,
                dto.InitialStock);

            await _vinylRepository.AddAsync(vinyl);
            await _unitOfWork.SaveChangesAsync();

            return new VinylDto(
                    vinyl.VinylId,
                    vinyl.AlbumTitle,
                    vinyl.Price,
                    vinyl.ReleaseYear,
                    vinyl.Image,
                    vinyl.Stock,
                    vinyl.BandId,
                    band.BandName
                    );
        }

        public async Task DecreaseStockAsync(int vinylId, int quantity)
        {
            var vinyl = await _vinylRepository.GetByIdAsync(vinylId);

            if (vinyl == null)
                throw new NotFoundException($"Vinyl with id {vinylId} was not found");

            vinyl.DecreaseStock(quantity);

            await _unitOfWork.SaveChangesAsync();

        }

        public async Task<List<VinylDto>> GetAllAsync()
        {
            var vinyls = await _vinylRepository.GetAllAsync();

            return vinyls.Select(v => new VinylDto(
                v.VinylId,
                v.AlbumTitle,
                v.Price,
                v.ReleaseYear,
                v.Image,
                v.Stock,
                v.BandId,
                v.Band.BandName
            )).ToList();
            
            
        }

        public async Task<VinylDto?> GetByIdAsync(int id)
        {
            var vinyl = await _vinylRepository.GetByIdAsync(id);

            if(vinyl == null)
                return null;

            return new VinylDto(
                vinyl.VinylId,
                vinyl.AlbumTitle,
                vinyl.Price,
                vinyl.ReleaseYear,
                vinyl.Image,
                vinyl.Stock,
                vinyl.BandId,
                vinyl.Band.BandName
                );
                
        }

        public async Task IncreaseStockAsync(int vinylId, int quantity)
        {
            var vinyl = await _vinylRepository.GetByIdAsync(vinylId);

            if (vinyl == null)
                throw new NotFoundException($"Vinyl with id {vinylId} was not found");

            vinyl.IncreaseStock(quantity);

            await _unitOfWork.SaveChangesAsync();
        }
    }
}
