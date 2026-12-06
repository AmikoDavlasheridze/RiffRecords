using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using RiffRecords.Domain.Exceptions;

namespace RiffRecords.Api.Middleware
{
    public class GlobalExceptionHandler : IExceptionHandler
    {
        private readonly IProblemDetailsService _problemDetailsService;
        private readonly ILogger<GlobalExceptionHandler> _logger;
        private readonly IHostEnvironment _enviroment;

        public GlobalExceptionHandler(
            IProblemDetailsService problemDetailsService,
            ILogger<GlobalExceptionHandler> logger,
            IHostEnvironment environment)
        {
            _problemDetailsService = problemDetailsService;
            _logger = logger;
            _enviroment = environment;
        }

        public async ValueTask<bool> TryHandleAsync(
            HttpContext httpContext,
            Exception exception,
            CancellationToken cancellationToken)
        {
            var (statusCode, title, code) = exception switch
            {
                DomainValidationException => (StatusCodes.Status400BadRequest,
                "Validation failed", "validation_error"),
                ConflictException => (StatusCodes.Status409Conflict, "Conflict", "conflict"),
                NotFoundException => (StatusCodes.Status404NotFound,
                "Resource not found", "not_found"),
                ConcurrencyException => (StatusCodes.Status409Conflict, "Concurrency conflict",
                "concurrency_conflict"),
                _ => (StatusCodes.Status500InternalServerError, "Internal server error", "internal_error")
            };

            if(exception is DomainException)
            {
                if(statusCode == StatusCodes.Status404NotFound)
                {
                    _logger.LogInformation(
                        "Resource not found on {Method} {Path}: {Message}",
                        httpContext.Request.Method, httpContext.Request.Path, exception.Message);
                }
                else
                {
                    _logger.LogWarning("{Title} ({Code}) on {Method} {Path}: {Message}",
                        title, code, httpContext.Request.Method,
                        httpContext.Request.Path, exception.Message);
                }
            }
            else
            {
                _logger.LogError(
                    exception,
                    "Unhandled exception on {Method} {Path}",
                    httpContext.Request.Method, httpContext.Request.Path);
            }

            var detail = exception is DomainException || _enviroment.IsDevelopment() 
                ? exception.Message 
                : "An unexpected error occurred.";

            httpContext.Response.StatusCode = statusCode;

            var problemDetails = new ProblemDetails
            {
                Status = statusCode,
                Title = title,
                Detail = detail,
                Extensions = { ["code"] = code }
            };

            return await _problemDetailsService.TryWriteAsync(new ProblemDetailsContext
            {
                HttpContext = httpContext,
                ProblemDetails = problemDetails
            });
                
        }
    }
}
