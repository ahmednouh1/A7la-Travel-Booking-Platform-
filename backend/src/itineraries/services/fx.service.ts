import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ExchangeRate } from '../schemas/exchange-rate.schema';

const CACHE_MS = 60 * 60 * 1000;

/** Fetches rates once an hour, keeps them in MongoDB, and converts any pair through USD. */
@Injectable()
export class FxService {
  private readonly logger = new Logger(FxService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectModel(ExchangeRate.name) private readonly model: Model<ExchangeRate>,
  ) {}

  /** fresh cache -> API -> old cache -> 503 */
  async getRates(): Promise<Record<string, number>> {
    const cached = await this.model.findOne({ base: 'USD' }).lean();
    if (cached && Date.now() - cached.fetchedAt.getTime() < CACHE_MS) return cached.rates;
    try {
      const rates = await this.fetchRates();
      await this.model.updateOne({ base: 'USD' }, { rates, fetchedAt: new Date() }, { upsert: true });
      return rates;
    } catch (error) {
      this.logger.warn(`FXRatesAPI failed: ${(error as Error).message}`);
      if (cached) return cached.rates; // old rates beat no rates
      throw new ServiceUnavailableException('Exchange rates are currently unavailable');
    }
  }

  convert(amount: number, from: string, to: string, rates: Record<string, number>): number {
    for (const code of [from, to]) {
      if (!rates[code]) throw new BadRequestException(`No exchange rate available for ${code}`);
    }
    return (amount / rates[from]) * rates[to];
  }

  private async fetchRates(): Promise<Record<string, number>> {
    const url = new URL('https://api.fxratesapi.com/latest');
    url.searchParams.set('base', 'USD');
    const key = this.config.get<string>('FXRATES_API_KEY');
    if (key) url.searchParams.set('api_key', key);

    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = (await response.json()) as { success?: boolean; rates?: Record<string, number> };
    if (body.success === false || !body.rates) throw new Error('Unexpected response');
    return { ...body.rates, USD: 1 };
  }
}