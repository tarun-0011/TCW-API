
import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { ApiExceptionFilter } from './api-exception.filter.js';

describe('ApiExceptionFilter', () => {
  let filter: ApiExceptionFilter;
  let request: Partial<Request>;
  let response: Partial<Response>;
  let host: ArgumentsHost;

  let statusMock: ReturnType<typeof vi.fn>;
  let jsonMock: ReturnType<typeof vi.fn>;
  let loggerErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    filter = new ApiExceptionFilter();

    request = {
      method: 'GET',
      url: '/api/v1/test',
    };

    statusMock = vi.fn().mockReturnThis();
    jsonMock = vi.fn().mockReturnThis();

    response = {
      status: statusMock as unknown as Response['status'],
      json: jsonMock as unknown as Response['json'],
    };

    host = {
      switchToHttp: vi.fn().mockReturnValue({
        getRequest: vi.fn().mockReturnValue(request),
        getResponse: vi.fn().mockReturnValue(response),
      }),
    } as unknown as ArgumentsHost;

    loggerErrorSpy = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should format an HttpException response', () => {
    const exception = new NotFoundException('Resource not found');

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);

    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Resource not found',
        path: '/api/v1/test',
        timestamp: expect.any(String),
      }),
    );

    expect(loggerErrorSpy).not.toHaveBeenCalled();
  });

  it('should handle string exception responses', () => {
    const exception = new HttpException(
      'Custom error message',
      HttpStatus.BAD_REQUEST,
    );

    filter.catch(exception, host);

    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Custom error message',
      }),
    );
  });

  it('should handle array validation messages', () => {
    const messages = [
      'email must be an email',
      'password must be longer than or equal to 8 characters',
    ];

    const exception = new BadRequestException({
      message: messages,
      error: 'Bad Request',
      statusCode: 400,
    });

    filter.catch(exception, host);

    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: HttpStatus.BAD_REQUEST,
        message: messages,
      }),
    );
  });

  it('should use a generic message for unexpected errors', () => {
    const exception = new Error('Sensitive database connection details');

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(
      HttpStatus.INTERNAL_SERVER_ERROR,
    );

    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Internal server error',
        path: '/api/v1/test',
      }),
    );

    expect(JSON.stringify(jsonMock.mock.calls)).not.toContain(
      'Sensitive database connection details',
    );
  });

  it('should log unexpected server errors', () => {
    const exception = new Error('Database unavailable');

    filter.catch(exception, host);

    expect(loggerErrorSpy).toHaveBeenCalledWith(
      'HTTP 500 GET /api/v1/test',
      exception.stack,
    );
  });

  it('should log HttpExceptions with 5xx status codes', () => {
    const exception = new InternalServerErrorException(
      'Internal failure',
    );

    filter.catch(exception, host);

    expect(loggerErrorSpy).toHaveBeenCalledWith(
      'HTTP 500 GET /api/v1/test',
      exception.stack,
    );
  });

  it('should not log client errors', () => {
    const exception = new BadRequestException('Invalid input');

    filter.catch(exception, host);

    expect(loggerErrorSpy).not.toHaveBeenCalled();
  });

  it('should safely handle non-Error exceptions', () => {
    filter.catch('unexpected failure', host);

    expect(statusMock).toHaveBeenCalledWith(
      HttpStatus.INTERNAL_SERVER_ERROR,
    );

    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Internal server error',
      }),
    );

    expect(loggerErrorSpy).toHaveBeenCalledWith(
      'HTTP 500 GET /api/v1/test',
      undefined,
    );
  });

  it('should produce a valid ISO timestamp', () => {
    filter.catch(new NotFoundException(), host);

    const body = jsonMock.mock.calls[0][0] as {
      timestamp: string;
    };

    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
  });
});
