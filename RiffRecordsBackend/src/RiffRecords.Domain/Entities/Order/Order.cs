using RiffRecords.Domain.Exceptions;
using System.Text.RegularExpressions;
using RiffRecords.Domain.Entities.Band;
using RiffRecords.Domain.Enum;

namespace RiffRecords.Domain.Entities.Order
{
    public class Order
    {
        private static readonly Regex PhonePattern = new(@"^\+?\d{9,15}$", RegexOptions.Compiled);
        private readonly List<OrderItem> _items = [];

        public int Id { get; private set; }
        public int UserId { get; private set; }
        public OrderStatus Status { get; private set; }
        public string FullName { get; private set; } = string.Empty;
        public string Address { get; private set; } = string.Empty;
        public string City { get; private set; } = string.Empty;
        public string Phone { get; private set; } = string.Empty;
        public decimal Total { get; private set; }
        public DateTime PlacedAt { get; private set; }
        public DateTime? ShippedAt { get; private set; }
        public DateTime? DeliveredAt { get; private set; }
        public DateTime? CancelledAt { get; private set; }

        public byte[] RowVersion { get; private set; } = [];

        public IReadOnlyCollection<OrderItem> Items => _items.AsReadOnly();

        private Order() { }

        public Order(int userId, string fullName, string address, string city, string phone)
        {
            if (userId <= 0)
                throw new DomainValidationException("User is required");

            UserId = userId;
            FullName = Required(fullName, "Full name", 100);
            Address = Required(address, "Address", 200);
            City = Required(city, "City", 100);
            Phone = NormalizePhone(phone);
            Status = OrderStatus.Placed;
            PlacedAt = DateTime.UtcNow;
        }

        // Takes the stock from the vinyl and snapshots its title and price,
        // so later price changes never affect this order.
        public void AddItem(Vinyl vinyl, int quantity)
        {
            ArgumentNullException.ThrowIfNull(vinyl);

            if (Status != OrderStatus.Placed)
                throw new ConflictException("Items can only be added to a new order");

            if (quantity <= 0)
                throw new DomainValidationException("Quantity must be positive");

            vinyl.DecreaseStock(quantity);

            var existing = _items.FirstOrDefault(i => i.VinylId == vinyl.VinylId);
            if (existing is null)
                _items.Add(new OrderItem(vinyl.VinylId, vinyl.AlbumTitle, vinyl.Price, quantity));
            else
                existing.Increase(quantity);

            Total = _items.Sum(i => i.LineTotal);
        }

        public void Ship()
        {
            if (Status != OrderStatus.Placed)
                throw new ConflictException($"Only placed orders can be shipped (order is {Status})");

            Status = OrderStatus.InTransit;
            ShippedAt = DateTime.UtcNow;
        }

        public void MarkDelivered()
        {
            if (Status != OrderStatus.InTransit)
                throw new ConflictException($"Only orders in transit can be delivered (order is {Status})");

            Status = OrderStatus.Delivered;
            DeliveredAt = DateTime.UtcNow;
        }

        // Customers can cancel while Placed; admins also while InTransit.
        // Stock is restored by the service, which loads the vinyls.
        public void Cancel(bool byAdmin)
        {
            switch (Status)
            {
                case OrderStatus.Placed:
                    break;
                case OrderStatus.InTransit when byAdmin:
                    break;
                case OrderStatus.InTransit:
                    throw new ConflictException("The order is already in transit and can no longer be cancelled");
                default:
                    throw new ConflictException($"A {Status.ToString().ToLowerInvariant()} order can not be cancelled");
            }

            Status = OrderStatus.Cancelled;
            CancelledAt = DateTime.UtcNow;
        }

        private static string Required(string value, string field, int maxLength)
        {
            if (string.IsNullOrWhiteSpace(value))
                throw new DomainValidationException($"{field} can not be blank");

            var trimmed = value.Trim();
            if (trimmed.Length > maxLength)
                throw new DomainValidationException($"{field} cannot exceed {maxLength} characters");

            return trimmed;
        }

        private static string NormalizePhone(string phone)
        {
            if (string.IsNullOrWhiteSpace(phone))
                throw new DomainValidationException("Phone can not be blank");

            var cleaned = new string(phone.Where(c => !char.IsWhiteSpace(c) && c != '-' && c != '(' && c != ')').ToArray());
            if (!PhonePattern.IsMatch(cleaned))
                throw new DomainValidationException("Phone must be 9 to 15 digits, optionally starting with +");

            return cleaned;
        }
    }
}
