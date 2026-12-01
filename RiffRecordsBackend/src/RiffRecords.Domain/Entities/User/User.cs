using RiffRecords.Domain.Enum;
using RiffRecords.Domain.Exceptions;      
namespace RiffRecords.Domain.Entities.User
{
    public class User
    {
        public int Id { get; private set; }                    
        public string Email { get; private set; } = string.Empty;
        public string PasswordHash { get; private set; } = string.Empty; 
        public string Username { get; private set; } = string.Empty;
        public UserRole Role { get; private set; } = UserRole.User;

        private User() { }                                      
        public User(string email, string username, string passwordHash)
        {
            if (string.IsNullOrWhiteSpace(email))
                throw new DomainValidationException("Email cannot be blank");     

            var trimmedEmail = email.Trim();                    
            if (trimmedEmail.Length > 100)                      
                throw new DomainValidationException("Email cannot exceed 100 characters");

            if (string.IsNullOrWhiteSpace(username))
                throw new DomainValidationException("Username cannot be blank");  

            var trimmedUsername = username.Trim();              
            if (trimmedUsername.Length > 50)                     
                throw new DomainValidationException("Username cannot exceed 50 characters");

            if (string.IsNullOrWhiteSpace(passwordHash))
                throw new DomainValidationException("Password cannot be blank");  

            Email = trimmedEmail;                                
            Username = trimmedUsername;                          
            PasswordHash = passwordHash;
        }

        public void PromoteToAdmin()
        {
            Role = UserRole.Admin;
        }
    }
}