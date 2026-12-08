using System;
using System.Collections.Generic;
using System.Text;

namespace RiffRecords.Application.Abstractions
{
    public interface IUnitOfWork
    {
        Task<int> SaveChangesAsync(CancellationToken ct = default);
        Task ExcuteInTransactionAsync(Func<CancellationToken, Task> action, CancellationToken ct = default);
    }
}
