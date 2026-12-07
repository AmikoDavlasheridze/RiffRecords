using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RiffRecords.Api.Security;
using RiffRecords.Application.Abstractions.serviceAbstractions;
using RiffRecords.Application.Dtos;
using RiffRecords.Domain.Enum;
using RiffRecords.Domain.Exceptions;

namespace RiffRecords.Api.Controllers
{
    [ApiController]
    [Route("api/orders")]
    [Authorize]
    public class OrdersController : ControllerBase
    {
        private readonly IOrderService _orderService;

        public OrdersController(IOrderService orderService)
        {
            _orderService = orderService;
        }

        [HttpPost]
        public async Task<IActionResult> PlaceOrder([FromBody] CreateOrderDto dto, CancellationToken ct)
        {
            var order = await _orderService.PlaceOrderAsync(User.GetUserId(), dto, ct);
            return CreatedAtAction(nameof(GetById), new { id = order.Id }, order);
        }

        [HttpGet]
        public async Task<IActionResult> GetMine(CancellationToken ct)
        {
            var orders = await _orderService.GetMyOrdersAsync(User.GetUserId(), ct);
            return Ok(orders);
        }

        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetById(int id, CancellationToken ct)
        {
            var order = await _orderService.GetOrderByIdAsync(id, User.GetUserId(), User.IsInRole("Admin"), ct);
            return Ok(order);
        }

        [HttpPost("{id:int}/cancel")]
        public async Task<IActionResult> Cancel(int id, CancellationToken ct)
        {
            await _orderService.CancelAsync(
                id, User.GetUserId(), User.IsInRole("Admin"), ct);
            return NoContent();
        }

        [Authorize(Roles = "Admin")]
        [HttpGet("/api/admin/orders")]
        public async Task<IActionResult> GetAllForAdmin([FromQuery] string? status, CancellationToken ct)
        {
            OrderStatus? parsedStatus = null;

            if (!string.IsNullOrWhiteSpace(status))
            {
                if (!Enum.TryParse<OrderStatus>(status.Trim(), ignoreCase: true, out var parsed)
                    || !Enum.IsDefined(parsed))
                {
                    throw new DomainValidationException(
                        $"Invalid status '{status}'. Allowed values: {string.Join(", ", Enum.GetNames<OrderStatus>())}");
                }

                parsedStatus = parsed;
            }

            var orders = await _orderService.GetAllOrdersAsync(parsedStatus, ct);
            return Ok(orders);   
        }

        [Authorize(Roles = "Admin")]
        [HttpPost("{id:int}/ship")]
        public async Task<IActionResult> Ship(int id, CancellationToken ct)
        {
            await _orderService.ShipAsync(id, ct);
            return NoContent();
        }

        [Authorize(Roles = "Admin")]
        [HttpPost("{id:int}/deliver")]
        public async Task<IActionResult> Deliver(int id, CancellationToken ct)
        {
            await _orderService.MarkDeliveredAsync(id, ct);
            return NoContent();
        }
    }
}
