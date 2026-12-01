using RiffRecords.Domain.Exceptions;

namespace RiffRecords.Domain.Entities.Order
{
    public class OrderItem
    {
        public int Id { get; private set; }
        public int OrderId { get; private set; }
        public int VinylId { get; private set; }
        public string AlbumTitle { get; private set; } = string.Empty;
        public decimal UnitPrice { get; private set; }
        public int Quantity { get; private set; }
        public decimal LineTotal => UnitPrice * Quantity;

        private OrderItem() { }

        public OrderItem(int vinylId, string albumTitle, decimal unitPrice, int quantity)
        {
            if (vinylId <= 0)
                throw new DomainValidationException("Vinyl is required");

            if (string.IsNullOrWhiteSpace(albumTitle))
                throw new DomainValidationException("Album title can not be blank");

            if (unitPrice < 0)
                throw new DomainValidationException("Price must be positive");

            if (quantity <= 0)
                throw new DomainValidationException("Quantity must be positive");

            VinylId = vinylId;
            AlbumTitle = albumTitle;
            UnitPrice = unitPrice;
            Quantity = quantity;
        }

        // Only Order.AddItem calls this, when the same vinyl is added twice.
        internal void Increase(int quantity)
        {
            if (quantity <= 0)
                throw new DomainValidationException("Quantity must be positive");

            Quantity += quantity;
        }
    }
}
