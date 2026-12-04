
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, BadRequestException } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { createObserveModule } from '@nestjs/observe';

import { ApiExceptionFilter } from './common/filters/api-exception.filter.js';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

const { ObserveInstrument } = createObserveModule();

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

// Temporary request diagnostic middleware: logs parsed body shape before validation.
// Does NOT log headers, cookies, tokens, or secrets.
const requestDiagnosticMiddleware = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  const contentType = req.headers['content-type'] ?? '';
  const isJson = contentType.includes('application/json');

  let bodyKeys: string[] = [];
  let nameType = 'absent';
  let nameLen = -1;
  let nameEmpty = false;
  let slugType = 'absent';
  let slugLen = -1;
  let slugEmpty = false;

  if (isJson && (req as any).body) {
    const body = (req as any).body;
    bodyKeys = Object.keys(body);
    nameType = typeof body.name;
    slugType = typeof body.slug;
    if (typeof body.name === 'string') {
      nameLen = body.name.length;
      nameEmpty = body.name.trim().length === 0;
    }
    if (typeof body.slug === 'string') {
      slugLen = body.slug.length;
      slugEmpty = body.slug.trim().length === 0;
    }
  }

  // eslint-disable-next-line no-console
  console.log(
    `[req-diag] ${req.method} ${req.url} | content-type=${contentType} | bodyKeys=[${bodyKeys.join(',')}] | nameType=${nameType} nameLen=${nameLen} nameEmpty=${nameEmpty} | slugType=${slugType} slugLen=${slugLen} slugEmpty=${slugEmpty}`,
  );

  next();
};

async function bootstrap() {
  // Validate required configuration before starting the server
  const adminBootstrapToken = process.env.ADMIN_BOOTSTRAP_TOKEN;
  if (!adminBootstrapToken) {
    throw new Error('ADMIN_BOOTSTRAP_TOKEN is required but not configured');
  }

  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const bootstrapTargetUserId = process.env.BOOTSTRAP_TARGET_USER_ID;

  if (nodeEnv === 'production') {
    if (!bootstrapTargetUserId) {
      throw new Error(
        'BOOTSTRAP_TARGET_USER_ID is required in production but not configured',
      );
    }
    if (!UUID_REGEX.test(bootstrapTargetUserId)) {
      throw new Error(
        'BOOTSTRAP_TARGET_USER_ID must be a valid UUID',
      );
    }
  }

  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    bodyParser: false,
  });

  app.use(express.json({
    verify: (req: any, _res, buf) => {
      req.rawBody = buf.toString();
    },
  }));
  app.use(express.urlencoded({ extended: true }));
  app.use(requestDiagnosticMiddleware);

  app.useGlobalFilters(new ApiExceptionFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
      exceptionFactory: (errors) => {
        // Temporary validation diagnostic: log validation errors before they become the HTTP response.
        // Does NOT log headers, cookies, tokens, or secrets.
        const details = errors.map((e) => {
          const constraints = e.constraints
            ? Object.entries(e.constraints).map(([k, v]) => `${k}:${v}`).join(';')
            : '';
          const value = e.value;
          const valueType = typeof value;
          const valueLen = typeof value === 'string' ? value.length : -1;
          return `{property:${e.property}, valueType:${valueType}, valueLen:${valueLen}, constraints:[${constraints}]}`;
        });
        // eslint-disable-next-line no-console
        console.log(`[val-diag] ${errors.length} validation error(s): ${details.join(' | ')}`);

        // Return a standard BadRequestException so the response shape is unchanged.
        throw new BadRequestException(errors);
      },
    }),
  );

  app.enableCors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  app.setGlobalPrefix('api/v1');

  const config = new DocumentBuilder()
    .setTitle('The Culture Women — Identity API')
    .setDescription(
      'Authentication, account management, and authorization backend for TCW.',
    )
    .setVersion('1.0.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Supabase access token',
      },
      'supabase-access-token',
    )
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'Token',
        description: 'Admin bootstrap token',
      },
      'admin-bootstrap-token',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.PORT) || 3001;
  await app.listen(port, '0.0.0.0');
}

await bootstrap();
