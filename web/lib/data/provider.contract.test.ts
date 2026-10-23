import { providerContract } from "./provider.contract";
import { MockDataProvider } from "./mock/provider";
export { providerContract } from "./provider.contract";
providerContract("Mock", () => new MockDataProvider());
