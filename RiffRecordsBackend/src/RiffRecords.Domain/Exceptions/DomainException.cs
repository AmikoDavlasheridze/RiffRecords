
namespace RiffRecords.Domain.Exceptions
{
    public abstract class DomainException : Exception
    {
        protected DomainException(string message) : base(message) { }

        protected DomainException(string message, Exception innerException) : base(message, innerException) { }
    }

    //Mpas to 400 Bad Request
    public sealed class DomainValidationException : DomainException
    {
        public DomainValidationException(string message) : base(message) { }
    }

    // Maps to 404 Not Found
    public sealed class NotFoundException : DomainException
    {
        public NotFoundException(string message) : base(message) { }
    }

    //Maps to 409 Conflict (business rule / state / duplicate conflict)
    public sealed class ConflictException : DomainException
    {
        public ConflictException(string message) : base(message) { }
    }

    //Maps to 409 Conflict (optimistic concurrency / RowVersion mismatch)
    public sealed class ConcurrencyException : DomainException
    {
        public ConcurrencyException(string message) : base(message) { }
        public ConcurrencyException(string message, Exception innerException) : base(message, innerException) { }
    }

}
