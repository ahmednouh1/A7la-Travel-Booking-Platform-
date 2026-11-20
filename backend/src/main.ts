import { NestFactory } from '@nestjs/core';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { ValidationPipe } from '@nestjs/common';
import{DocumentBuilder, SwaggerModule} from '@nestjs/swagger';
import  cookieParser from 'cookie-parser';
import helmet from 'helmet';

import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.setGlobalPrefix('api');
  // Keep helmet's protections, but don't force https on localhost (Safari then can't load Swagger UI)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { upgradeInsecureRequests: null },
      },
    }),
  );
  app.use(cookieParser());

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));

app.enableCors({
  origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
  credentials: true,
});

const config = new DocumentBuilder()
  .setTitle('Travel API')
  .setDescription('Travel API documentation')
  .setVersion('1.0')
  .addBearerAuth()
  .addCookieAuth('access_token')
  .build();
SwaggerModule.setup(
  'api/docs',
  app,
  SwaggerModule.createDocument(app, config),
);
await app.listen(process.env.PORT ?? 3001);
}
bootstrap();
  


