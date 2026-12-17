using System.ComponentModel.DataAnnotations;
using RiffRecords.Domain.Enum;

namespace RiffRecords.Application.Dtos
{
    public record RegisterUserDto(
        [property: Required, EmailAddress, MaxLength(100)] string Email,
        [property: Required, MaxLength(50)] string Username,
        [property: Required, MinLength(6), MaxLength(128)] string Password
    );

    public record LoginUserDto(
        [property: Required, EmailAddress, MaxLength(100)] string Email,
        [property: Required, MaxLength(128)] string Password
    );

    public record UserDto(int Id, string Email, string Username, UserRole Role);
}