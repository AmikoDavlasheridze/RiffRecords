using Microsoft.EntityFrameworkCore;
using RiffRecords.Domain.Entities.Band;
using RiffRecords.Domain.Entities.Order;
using RiffRecords.Domain.Entities.User;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace RiffRecords.Infrastructure.Persistence
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {
        }

        public DbSet<Band> Bands => Set<Band>();
        public DbSet<Vinyl> Vinyls => Set<Vinyl>();
        public DbSet<User> Users => Set<User>();
        public DbSet<WishlistedItem> WishlistedItems => Set<WishlistedItem>();
        public DbSet<Order> Orders => Set<Order>();
        public DbSet<OrderItem> OrderItems => Set<OrderItem>();

        protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
        {
            configurationBuilder.Properties<DateTime>()
                .HaveConversion<UtcDateTimeConverter>();
        }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
        }

        private sealed class UtcDateTimeConverter : ValueConverter<DateTime, DateTime>
        {
            public UtcDateTimeConverter()
                : base(
                      v => v.Kind == DateTimeKind.Utc ? v : v.ToUniversalTime(),
                      v => DateTime.SpecifyKind(v, DateTimeKind.Utc))
            {
            }
        }
    }
}
