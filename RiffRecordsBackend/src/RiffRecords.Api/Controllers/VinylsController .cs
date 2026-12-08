using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RiffRecords.Application.Abstractions.serviceAbstractions;
using RiffRecords.Application.Dtos;

namespace RiffRecords.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class VinylsController : ControllerBase
    {
        private readonly IVinylService _vinylService;

        public VinylsController(IVinylService vinylService)
        {
            _vinylService = vinylService;
        }

        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var vinyls = await _vinylService.GetAllAsync();
            return Ok(vinyls);
        }

        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetById(int id)
        {
            var vinyl = await _vinylService.GetByIdAsync(id);
            if (vinyl == null)
                return NotFound();

            return Ok(vinyl);
        }

        [HttpGet("{id:int}/details")]
        public async Task<IActionResult> GetDetails(int id, CancellationToken ct)
        {
            var vinyl = await _vinylService.GetDetailsByIdAsync(id, ct);
            if (vinyl == null)
                return NotFound();

            return Ok(vinyl);
        }

        [Authorize(Roles = "Admin")]
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateVinylDto dto)
        {
            var vinyl = await _vinylService.CreateAsync(dto);
            return CreatedAtAction(nameof(GetById), new { id = vinyl.VinylId }, vinyl);
        }

        [Authorize(Roles = "Admin")]
        [HttpPut("{id:int}")]
        public async Task<IActionResult> Update(int id, [FromBody] UpdateVinylDto dto, CancellationToken ct)
        {
            await _vinylService.UpdateAsync(id, dto, ct);
            return NoContent();
        }

        [Authorize(Roles = "Admin")]
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id, CancellationToken ct)
        {
            await _vinylService.DeleteAsync(id, ct);
            return NoContent();
        }

        [Authorize(Roles = "Admin")]
        [HttpPost("{id:int}/increase-stock")]
        public async Task<IActionResult> IncreaseStock(int id, [FromQuery] int quantity)
        {
            await _vinylService.IncreaseStockAsync(id, quantity);
            return NoContent();
        }

        [Authorize(Roles = "Admin")]
        [HttpPost("{id:int}/decrease-stock")]
        public async Task<IActionResult> DecreaseStock(int id, [FromQuery] int quantity)
        {
            await _vinylService.DecreaseStockAsync(id, quantity);
            return NoContent();
        }

        [Authorize(Roles = "Admin")]
        [HttpPost("{id:int}/tracks")]
        public async Task<IActionResult> AddTrack(int id, [FromBody] UpsertTrackDto dto, CancellationToken ct)
        {
            var track = await _vinylService.AddTrackAsync(id, dto, ct);
            return CreatedAtAction(nameof(GetDetails), new { id }, track);
        }

        [Authorize(Roles = "Admin")]
        [HttpPut("{id:int}/tracks/{trackId:int}")]
        public async Task<IActionResult> UpdateTrack(
            int id, int trackId, [FromBody] UpsertTrackDto dto, CancellationToken ct)
        {
            await _vinylService.UpdateTrackAsync(id, trackId, dto, ct);
            return NoContent();
        }

        [Authorize(Roles = "Admin")]
        [HttpDelete("{id:int}/tracks/{trackId:int}")]
        public async Task<IActionResult> DeleteTrack(int id, int trackId, CancellationToken ct)
        {
            await _vinylService.DeleteTrackAsync(id, trackId, ct);
            return NoContent();
        }

        [Authorize(Roles = "Admin")]
        [HttpPost("{id:int}/tracks/{trackId:int}/famous")]
        public async Task<IActionResult> SetFamousTrack(int id, int trackId, CancellationToken ct)
        {
            await _vinylService.SetFamousTrackAsync(id, trackId, ct);
            return NoContent();
        }
    }
}