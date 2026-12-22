import type { City } from "@/lib/types";
import { cities } from "@/lib/test/fixtures/cities";
import type { CityRepository } from "@/lib/repositories/city-repository";

export const mockCityRepository: CityRepository = {
  findAll(): Promise<City[]> {
    return Promise.resolve(cities);
  },
};
