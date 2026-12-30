import { test, expect, mock, beforeEach, afterEach } from "bun:test";

// ---------------------------------------------------------------------------
// Mock module dependencies before importing index.ts
// ---------------------------------------------------------------------------

const mockAccess = mock();
const mockReadFile = mock();
const mockWriteFile = mock();
const mockMkdir = mock();

mock.module("node:fs/promises", () => ({
  access: mockAccess,
  readFile: mockReadFile,
  writeFile: mockWriteFile,
  mkdir: mockMkdir,
}));

const mockHomedir = mock(() => "/fake/home");
mock.module("node:os", () => ({ homedir: mockHomedir }));

const mockAxiosGet = mock();
mock.module("axios", () => ({
  default: { get: mockAxiosGet },
  get: mockAxiosGet,
}));

const mockWebSocketInstance = {
  on: mock(),
  send: mock(),
  readyState: 1, // WebSocket.OPEN
};
mock.module("ws", () => ({
  default: mock(() => mockWebSocketInstance),
}));

const mockCreateInterface = mock(() => ({
  question: mock(),
  close: mock(),
}));
mock.module("node:readline/promises", () => ({
  default: { createInterface: mockCreateInterface },
  createInterface: mockCreateInterface,
}));

// Mock process.exit globally so tests don't kill the runner
const mockExit = mock(() => {});
const originalExit = process.exit;

// ---------------------------------------------------------------------------
// Import the module under test (after mocks are registered)
// ---------------------------------------------------------------------------

import {
  checkAuthDirectoryExist,
  readAuthToken,
  saveAuthToken,
  deleteAuthToken,
  verifyAuthCodeViaHttp,
  userAuthenticaton,
  promptForAuthToken,
  terminalInput,
  connectWebSocket,
  getAuthDir,
  getTokenFile,
} from "..";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function resetAllMocks() {
  mockAccess.mockClear();
  mockReadFile.mockClear();
  mockWriteFile.mockClear();
  mockMkdir.mockClear();
  mockHomedir.mockClear();
  mockAxiosGet.mockClear();
  mockWebSocketInstance.on.mockClear();
  mockWebSocketInstance.send.mockClear();
  mockCreateInterface.mockClear();
  mockExit.mockClear();
}

beforeEach(() => {
  resetAllMocks();
  mockHomedir.mockReturnValue("/fake/home");
  process.exit = mockExit;
});

afterEach(() => {
  resetAllMocks();
  process.exit = originalExit;
});

// ---------------------------------------------------------------------------
// getAuthDir / getTokenFile
// ---------------------------------------------------------------------------

test("getAuthDir returns the auth directory path", () => {
  expect(getAuthDir()).toBe("/fake/home/.theAutomationAuth");
  expect(mockHomedir).toHaveBeenCalled();
});

test("getTokenFile returns the token file path", () => {
  expect(getTokenFile()).toBe("/fake/home/.theAutomationAuth/token.txt");
});

// ---------------------------------------------------------------------------
// checkAuthDirectoryExist
// ---------------------------------------------------------------------------

test("checkAuthDirectoryExist returns the auth dir path when it exists", async () => {
  mockAccess.mockResolvedValue(undefined);

  const result = await checkAuthDirectoryExist();

  expect(mockAccess).toHaveBeenCalledTimes(1);
  expect(mockAccess).toHaveBeenCalledWith(
    expect.stringContaining(".theAutomationAuth")
  );
  expect(result).toBe("/fake/home/.theAutomationAuth");
});

test("checkAuthDirectoryExist throws when the auth dir does not exist", async () => {
  mockAccess.mockRejectedValue(new Error("ENOENT"));

  await expect(checkAuthDirectoryExist()).rejects.toThrow(
    "Auth Directory not exist"
  );
});

// ---------------------------------------------------------------------------
// readAuthToken
// ---------------------------------------------------------------------------

test("readAuthToken returns the token string from the file", async () => {
  mockReadFile.mockResolvedValue("abc-123-token");

  const result = await readAuthToken("/fake/home/.theAutomationAuth");

  expect(mockReadFile).toHaveBeenCalledWith(
    "/fake/home/.theAutomationAuth/token.txt",
    "utf-8"
  );
  expect(result).toBe("abc-123-token");
});

test("readAuthToken throws when the token file is empty", async () => {
  mockReadFile.mockResolvedValue("   ");

  await expect(
    readAuthToken("/fake/home/.theAutomationAuth")
  ).rejects.toThrow("Auth token is empty");
});

test("readAuthToken throws when the token file does not exist", async () => {
  mockReadFile.mockRejectedValue(new Error("ENOENT"));

  await expect(
    readAuthToken("/fake/home/.theAutomationAuth")
  ).rejects.toThrow("ENOENT");
});

// ---------------------------------------------------------------------------
// saveAuthToken
// ---------------------------------------------------------------------------

test("saveAuthToken creates the auth dir and writes the token file", async () => {
  mockMkdir.mockResolvedValue(undefined);
  mockWriteFile.mockResolvedValue(undefined);

  await saveAuthToken("test-token-123");

  expect(mockMkdir).toHaveBeenCalledWith(
    "/fake/home/.theAutomationAuth",
    { recursive: true }
  );
  expect(mockWriteFile).toHaveBeenCalledWith(
    "/fake/home/.theAutomationAuth/token.txt",
    "test-token-123",
    "utf-8"
  );
});

// ---------------------------------------------------------------------------
// deleteAuthToken
// ---------------------------------------------------------------------------

test("deleteAuthToken clears the token file when it exists", async () => {
  mockAccess.mockResolvedValue(undefined);
  mockWriteFile.mockResolvedValue(undefined);

  await deleteAuthToken();

  expect(mockAccess).toHaveBeenCalledWith(
    "/fake/home/.theAutomationAuth/token.txt"
  );
  expect(mockWriteFile).toHaveBeenCalledWith(
    "/fake/home/.theAutomationAuth/token.txt",
    "",
    "utf-8"
  );
});

test("deleteAuthToken does not throw when the token file does not exist", async () => {
  mockAccess.mockRejectedValue(new Error("ENOENT"));

  await expect(deleteAuthToken()).resolves.toBeUndefined();
});

// ---------------------------------------------------------------------------
// verifyAuthCodeViaHttp
// ---------------------------------------------------------------------------

test("verifyAuthCodeViaHttp returns true when the server responds 200", async () => {
  mockAxiosGet.mockResolvedValue({ status: 200 });

  const result = await verifyAuthCodeViaHttp("valid-token");

  expect(mockAxiosGet).toHaveBeenCalledWith(
    "http://localhost:3000/spawner-auth",
    expect.objectContaining({
      headers: { "Content-Type": "application/json" },
    })
  );
  expect(result).toBe(true);
});

test("verifyAuthCodeViaHttp returns false when the server responds 401", async () => {
  const error = new Error("Unauthorized");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (error as any).response = { status: 401, data: { message: "Unauthorized" } };
  mockAxiosGet.mockRejectedValue(error);

  const result = await verifyAuthCodeViaHttp("invalid-token");

  expect(result).toBe(false);
});

test("verifyAuthCodeViaHttp returns false when the HTTP request throws", async () => {
  mockAxiosGet.mockRejectedValue(new Error("Network error"));

  const result = await verifyAuthCodeViaHttp("any-token");

  expect(result).toBe(false);
});

// ---------------------------------------------------------------------------
// userAuthenticaton
// ---------------------------------------------------------------------------

test("userAuthenticaton proceeds when a valid stored token exists", async () => {
  mockAccess.mockResolvedValue(undefined);
  mockReadFile.mockResolvedValue("valid-stored-token");
  mockAxiosGet.mockResolvedValue({ status: 200 });

  await userAuthenticaton();

  expect(mockAxiosGet).toHaveBeenCalled();
  expect(mockCreateInterface).not.toHaveBeenCalled();
  expect(mockExit).not.toHaveBeenCalled();
});

test("userAuthenticaton deletes invalid token and prompts user", async () => {
  mockAccess.mockResolvedValue(undefined);
  mockReadFile.mockResolvedValue("invalid-stored-token");
  mockAxiosGet.mockResolvedValue({ status: 401 });
  mockCreateInterface.mockReturnValue({
    question: mock().mockResolvedValue("new-token"),
    close: mock(),
  });
  mockMkdir.mockResolvedValue(undefined);
  mockWriteFile.mockResolvedValue(undefined);
  mockAxiosGet.mockResolvedValueOnce({ status: 401 }).mockResolvedValueOnce({ status: 200 });

  await userAuthenticaton();

  expect(mockAxiosGet).toHaveBeenCalled();
  expect(mockWriteFile).toHaveBeenCalledWith(
    "/fake/home/.theAutomationAuth/token.txt",
    "",
    "utf-8"
  );
  expect(mockCreateInterface).toHaveBeenCalled();
  expect(mockExit).not.toHaveBeenCalled();
});

test("userAuthenticaton prompts user when auth directory does not exist", async () => {
  mockAccess.mockRejectedValue(new Error("ENOENT"));
  mockCreateInterface.mockReturnValue({
    question: mock().mockResolvedValue("new-token"),
    close: mock(),
  });
  mockMkdir.mockResolvedValue(undefined);
  mockWriteFile.mockResolvedValue(undefined);
  mockAxiosGet.mockResolvedValue({ status: 200 });

  await userAuthenticaton();

  expect(mockCreateInterface).toHaveBeenCalled();
  expect(mockExit).not.toHaveBeenCalled();
});

// ---------------------------------------------------------------------------
// promptForAuthToken
// ---------------------------------------------------------------------------

test("promptForAuthToken saves the token when a valid code is provided", async () => {
  const questionMock = mock().mockResolvedValue("valid-user-code");
  mockCreateInterface.mockReturnValue({
    question: questionMock,
    close: mock(),
  });
  mockAxiosGet.mockResolvedValue({ status: 200 });
  mockMkdir.mockResolvedValue(undefined);
  mockWriteFile.mockResolvedValue(undefined);

  await promptForAuthToken();

  expect(questionMock).toHaveBeenCalledWith(
    "Please enter your auth code (test code: 7c9e6679-7425-40de-944b-e07fc1f90ae7): "
  );
  expect(mockAxiosGet).toHaveBeenCalledWith(
    "http://localhost:3000/spawner-auth",
    expect.objectContaining({
      data: { token: "valid-user-code" },
    })
  );
  expect(mockWriteFile).toHaveBeenCalledWith(
    "/fake/home/.theAutomationAuth/token.txt",
    "valid-user-code",
    "utf-8"
  );
  expect(mockExit).not.toHaveBeenCalled();
});

test("promptForAuthToken exits without saving when no code is provided", async () => {
  const questionMock = mock().mockResolvedValue("");
  mockCreateInterface.mockReturnValue({
    question: questionMock,
    close: mock(),
  });
  mockAxiosGet.mockResolvedValue({ status: 200 });

  await promptForAuthToken();

  expect(questionMock).toHaveBeenCalled();
  expect(mockWriteFile).not.toHaveBeenCalled();
  expect(mockExit).toHaveBeenCalledWith(0);
});

test("promptForAuthToken deletes token and exits when the code is invalid", async () => {
  const questionMock = mock().mockResolvedValue("bad-code");
  mockCreateInterface.mockReturnValue({
    question: questionMock,
    close: mock(),
  });
  mockAxiosGet.mockResolvedValue({ status: 401 });
  mockAccess.mockResolvedValue(undefined);
  mockWriteFile.mockResolvedValue(undefined);

  await promptForAuthToken();

  expect(mockWriteFile).toHaveBeenCalledWith(
    "/fake/home/.theAutomationAuth/token.txt",
    "",
    "utf-8"
  );
  expect(mockExit).toHaveBeenCalledWith(0);
});

// ---------------------------------------------------------------------------
// terminalInput
// ---------------------------------------------------------------------------

test("terminalInput returns the trimmed user input", async () => {
  const questionMock = mock().mockResolvedValue("  hello world  ");
  mockCreateInterface.mockReturnValue({
    question: questionMock,
    close: mock(),
  });

  const result = await terminalInput("Enter something: ");

  expect(questionMock).toHaveBeenCalledWith("Enter something: ");
  expect(result).toBe("hello world");
});

test("terminalInput returns trimmed input when no message is provided", async () => {
  const questionMock = mock().mockResolvedValue("test");
  mockCreateInterface.mockReturnValue({
    question: questionMock,
    close: mock(),
  });

  const result = await terminalInput();

  expect(questionMock).toHaveBeenCalledWith("");
  expect(result).toBe("test");
});

// ---------------------------------------------------------------------------
// connectWebSocket
// ---------------------------------------------------------------------------

test("connectWebSocket creates a WebSocket connection and sets up handlers", () => {
  connectWebSocket();

  expect(mockWebSocketInstance.on).toHaveBeenCalledWith("open", expect.any(Function));
  expect(mockWebSocketInstance.on).toHaveBeenCalledWith("message", expect.any(Function));
  expect(mockWebSocketInstance.on).toHaveBeenCalledWith("close", expect.any(Function));
  expect(mockWebSocketInstance.on).toHaveBeenCalledWith("error", expect.any(Function));
});
