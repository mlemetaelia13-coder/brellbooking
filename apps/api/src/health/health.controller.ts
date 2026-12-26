import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";

type HealthResponse = {
  status: "ok";
  service: "brellbook-api";
};

@ApiTags("health")
@Controller()
export class HealthController {
  @Get("health")
  @ApiOperation({ summary: "API health check" })
  @ApiOkResponse({ description: "The API process is healthy." })
  getHealth(): HealthResponse {
    return {
      status: "ok",
      service: "brellbook-api",
    };
  }
}
