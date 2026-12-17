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

        public VinylService(
            IVinylRepository vinylRepository,
            IUnitOfWork unitOfWork,
            IBandRepository bandRepository)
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

            vinyl.SetDetails(dto.Description, dto.Label, dto.RuntimeSeconds);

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
                band.BandName);
        }

        public async Task UpdateAsync(int vinylId, UpdateVinylDto dto, CancellationToken ct = default)
        {
            var vinyl = await _vinylRepository.GetByIdAsync(vinylId)
                ?? throw new NotFoundException($"Vinyl with id {vinylId} was not found");

            vinyl.Update(dto.AlbumTitle, dto.Price, dto.ReleaseYear, dto.Image);
            vinyl.SetDetails(dto.Description, dto.Label, dto.RuntimeSeconds);

            await _unitOfWork.SaveChangesAsync(ct);
        }

        public async Task DeleteAsync(int vinylId, CancellationToken ct = default)
        {
            var vinyl = await _vinylRepository.GetByIdAsync(vinylId)
                ?? throw new NotFoundException($"Vinyl with id {vinylId} was not found");

            if (await _vinylRepository.HasBeenOrderedAsync(vinylId, ct))
                throw new ConflictException("Cannot delete a vinyl that appears on existing orders.");

            _vinylRepository.Delete(vinyl);
            await _unitOfWork.SaveChangesAsync(ct);
        }

        public async Task DecreaseStockAsync(int vinylId, int quantity)
        {
            var vinyl = await _vinylRepository.GetByIdAsync(vinylId)
                ?? throw new NotFoundException($"Vinyl with id {vinylId} was not found");

            vinyl.DecreaseStock(quantity);
            await _unitOfWork.SaveChangesAsync();
        }

        public async Task IncreaseStockAsync(int vinylId, int quantity)
        {
            var vinyl = await _vinylRepository.GetByIdAsync(vinylId)
                ?? throw new NotFoundException($"Vinyl with id {vinylId} was not found");

            vinyl.IncreaseStock(quantity);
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
                v.Band.BandName)).ToList();
        }

        public async Task<VinylDto?> GetByIdAsync(int id)
        {
            var vinyl = await _vinylRepository.GetByIdAsync(id);
            if (vinyl == null)
                return null;

            return new VinylDto(
                vinyl.VinylId,
                vinyl.AlbumTitle,
                vinyl.Price,
                vinyl.ReleaseYear,
                vinyl.Image,
                vinyl.Stock,
                vinyl.BandId,
                vinyl.Band.BandName);
        }

        public async Task<VinylDetailsDto?> GetDetailsByIdAsync(int id, CancellationToken ct = default)
        {
            var vinyl = await _vinylRepository.GetByIdWithTracksAsync(id, ct);
            if (vinyl == null)
                return null;

            return new VinylDetailsDto(
                vinyl.VinylId,
                vinyl.AlbumTitle,
                vinyl.Price,
                vinyl.ReleaseYear,
                vinyl.Image,
                vinyl.Stock,
                vinyl.BandId,
                vinyl.Band.BandName,
                vinyl.Description,
                vinyl.Label,
                vinyl.RuntimeSeconds,
                vinyl.Tracks
                    .OrderBy(t => t.TrackNumber)
                    .Select(t => new AdminTrackDto(
                        t.Id,
                        t.TrackNumber,
                        t.TrackName,
                        t.DurationSeconds,
                        t.IsFamous))
                    .ToList());
        }

        public async Task<AdminTrackDto> AddTrackAsync(int vinylId, UpsertTrackDto dto, CancellationToken ct = default)
        {
            var vinyl = await _vinylRepository.GetByIdWithTracksAsync(vinylId, ct)
                ?? throw new NotFoundException($"Vinyl with id {vinylId} was not found");

            var track = vinyl.AddTrack(dto.TrackNumber, dto.Name, dto.DurationSeconds, dto.IsFamous);
            await _unitOfWork.SaveChangesAsync(ct);

            return new AdminTrackDto(
                track.Id,
                track.TrackNumber,
                track.TrackName,
                track.DurationSeconds,
                track.IsFamous);
        }

        public async Task UpdateTrackAsync(int vinylId, int trackId, UpsertTrackDto dto, CancellationToken ct = default)
        {
            var vinyl = await _vinylRepository.GetByIdWithTracksAsync(vinylId, ct)
                ?? throw new NotFoundException($"Vinyl with id {vinylId} was not found");

            vinyl.UpdateTrack(trackId, dto.TrackNumber, dto.Name, dto.DurationSeconds);
            await _unitOfWork.SaveChangesAsync(ct);
        }

        public async Task DeleteTrackAsync(int vinylId, int trackId, CancellationToken ct = default)
        {
            var vinyl = await _vinylRepository.GetByIdWithTracksAsync(vinylId, ct)
                ?? throw new NotFoundException($"Vinyl with id {vinylId} was not found");

            vinyl.RemoveTrack(trackId);
            await _unitOfWork.SaveChangesAsync(ct);
        }

        public async Task SetFamousTrackAsync(int vinylId, int trackId, CancellationToken ct = default)
        {
            await _unitOfWork.ExecuteInTransactionAsync(async token =>
            {
                var vinyl = await _vinylRepository.GetByIdWithTracksAsync(vinylId, token)
                    ?? throw new NotFoundException($"Vinyl with id {vinylId} was not found");

                if (vinyl.IsTrackFamous(trackId))
                    return;

                // Clear the previous famous track in SQL first so IX_Tracks_OneFamousPerVinyl never collides.
                if (vinyl.ClearFamousTrack())
                    await _unitOfWork.SaveChangesAsync(token);

                vinyl.MarkTrackAsFamous(trackId);
                await _unitOfWork.SaveChangesAsync(token);
            }, ct);
        }
    }
}