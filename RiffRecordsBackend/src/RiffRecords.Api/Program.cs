using Microsoft.OpenApi;
using RiffRecords.Application;
using RiffRecords.Infrastructure;
using Microsoft.IdentityModel.Tokens;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using RiffRecords.Api.Security;
using RiffRecords.Application.Options;
using RiffRecords.Application.Services;
using RiffRecords.Infrastructure.Persistence;
using RiffRecords.Infrastructure.Persistence.Seed;
using RiffRecords.Api.Middleware;
using Serilog;
using Serilog.Formatting.Compact;


Log.Logger = new LoggerConfiguration()
    .WriteTo.Console()
    .CreateBootstrapLogger();

try
{
    var builder = WebApplication.CreateBuilder(args);

    builder.Host.UseSerilog((context, services, configuration) =>
    {
        configuration
        .ReadFrom.Configuration(context.Configuration)
        .ReadFrom.Services(services)
        .Enrich.FromLogContext();

        if (context.HostingEnvironment.IsDevelopment())
        {
            configuration.WriteTo.Console(
                outputTemplate: "[{Timestamp:HH:mm:ss} {Level:u3}] {Message:lj}" +
                " {Properties:j}{NewLine}{Exception}");
        }
        else
        {
            configuration.WriteTo.Console(new RenderedCompactJsonFormatter());
        }
    });

    var signingKeyBase64 = builder.Configuration["Jwt:SigningKey"]
    ?? throw new InvalidOperationException("Signing key is not configured.");

    var signingKey = new SymmetricSecurityKey(
        Convert.FromBase64String(signingKeyBase64));

    var jwtIssuer = builder.Configuration["Jwt:Issuer"]
        ?? throw new InvalidOperationException("Jwt:Issuer is missing.");

    var jwtAudience = builder.Configuration["Jwt:Audience"]
        ?? throw new InvalidOperationException("Jwt:Audience is missing.");

    builder.Services.AddSingleton(new JwtTokenService(
        new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256),
        jwtIssuer,
        jwtAudience));

    builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddJwtBearer(options =>
        {
            options.MapInboundClaims = false;
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                IssuerSigningKey = signingKey,
                ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
                ValidateIssuerSigningKey = true,
                ValidIssuer = jwtIssuer,
                ValidateAudience = true,
                ValidAudience = jwtAudience,
                ValidateLifetime = true,
                RoleClaimType = "role",
            };
        });

    builder.Services.AddAuthorization();

    builder.Services.AddControllers();
    builder.Services.AddApplication();
    builder.Services.AddInfrastructure(builder.Configuration);
    builder.Services.AddOpenApi(options =>
    {
        options.AddOperationTransformer((operation, _, _) =>
        {
            foreach (var parameter in operation.Parameters ?? [])
            {
                if (parameter.Schema is OpenApiSchema { Format: "int32" } schema &&
                    schema.Type == (JsonSchemaType.Integer | JsonSchemaType.String))
                {
                    schema.Type = JsonSchemaType.Integer;
                    schema.Pattern = null;
                }
            }

            return Task.CompletedTask;
        });
    });

    var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];

    builder.Services.AddCors(options =>
        options.AddPolicy("Frontend", policy => policy
            .WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()));

    builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
    builder.Services.AddProblemDetails(options =>
    {
        options.CustomizeProblemDetails = ctx =>
        {
            ctx.ProblemDetails.Extensions["traceId"] = ctx.HttpContext.TraceIdentifier;
        };
    });

    var app = builder.Build();

    app.UseSerilogRequestLogging(options =>
    {
        options.EnrichDiagnosticContext = (diagnosticContext, httpContext) =>
        {
            diagnosticContext.Set("TraceId", httpContext.TraceIdentifier);
            var userId = httpContext.User.FindFirst("sub")?.Value;
            if (userId is not null)
                diagnosticContext.Set("UserId", userId);
        };
    });

    app.UseCors("Frontend");
    app.UseExceptionHandler();
    app.UseStatusCodePages();

    if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
        await app.Services.MigrateDatabaseAsync();

    if (app.Configuration.GetValue<bool>("Database:SeedCatalog"))
        await app.Services.SeedCatalogAsync();

    var seed = app.Configuration.GetSection(AdminSeedOptions.SectionName).Get<AdminSeedOptions>();
    if (string.IsNullOrWhiteSpace(seed?.Email) || string.IsNullOrWhiteSpace(seed?.Password))
    {
        app.Logger.LogWarning("AdminSeed not configured; skipping admin seeding");
    }
    else
    {
        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AdminSeeder>().SeedAsync(seed);
    }

    if (app.Environment.IsDevelopment())
    {
        app.MapOpenApi();
        app.UseSwaggerUI(options =>
            options.SwaggerEndpoint("/openapi/v1.json", "RiffRecords API"));
    }


    app.UseAuthentication();
    app.UseAuthorization();
    app.MapControllers();
    await app.RunAsync();
}
catch(Exception ex) when (ex is not HostAbortedException)
{
    Log.Fatal(ex, "RiffRecords API terminated unexpectedly");
    throw;
}
finally
{
    await Log.CloseAndFlushAsync();
}
