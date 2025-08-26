import { describe, expect, it, vi, beforeEach } from "vitest";

// Interfaces for type safety
interface ClarityResponse<T> {
  ok: boolean;
  value: T | number; // number for error codes
}

interface LoanDetails {
  farmer: string;
  amountRequested: number;
  amountFunded: number;
  interestRate: number;
  duration: number;
  collateralNfts: number[];
  status: string;
  createdAt: number;
  fundedAt: number | null;
  expiryAt: number | null;
  riskScore: number;
  description: string;
}

interface LoanMetadata {
  farmLocation: string;
  cropType: string;
  expectedYield: number;
  additionalNotes: string;
}

interface FundingHistory {
  amount: number;
  timestamp: number;
}

interface ContractState {
  loanCounter: number;
  platformFeeBasisPoints: number;
  riskThreshold: number;
  loans: Map<number, LoanDetails>;
  loanMetadata: Map<number, LoanMetadata>;
  loanFundingHistory: Map<string, FundingHistory>; // Key as `${loanId}-${lender}`
}

// Mock contract implementation
class LoanRequestMock {
  private state: ContractState = {
    loanCounter: 0,
    platformFeeBasisPoints: 50,
    riskThreshold: 70,
    loans: new Map(),
    loanMetadata: new Map(),
    loanFundingHistory: new Map(),
  };

  private blockHeight = 1000; // Mock block height

  private ERR_UNAUTHORIZED = 100;
  private ERR_INVALID_AMOUNT = 101;
  private ERR_INVALID_RATE = 102;
  private ERR_INVALID_DURATION = 103;
  private ERR_LOAN_NOT_FOUND = 104;
  private ERR_LOAN_NOT_PENDING = 105;
  private ERR_COLLATERAL_INVALID = 106;
  private ERR_USER_NOT_REGISTERED = 107;
  private ERR_ALREADY_FUNDED = 108;
  private ERR_INSUFFICIENT_FUNDING = 109;
  private ERR_MAX_COLLATERALS_EXCEEDED = 110;
  private ERR_INVALID_STATUS = 111;
  private ERR_RISK_ASSESSMENT_FAILED = 112;
  private ERR_LOAN_EXPIRED = 113;
  private ERR_INVALID_PARAMETER = 114;

  private MIN_LOAN_AMOUNT = 1000000;
  private MAX_LOAN_AMOUNT = 100000000000;
  private MAX_INTEREST_RATE = 2000;
  private MIN_DURATION = 30;
  private MAX_DURATION = 105120;
  private MAX_COLLATERALS = 5;

  private LOAN_STATUS_PENDING = "pending";
  private LOAN_STATUS_FUNDING = "funding";
  private LOAN_STATUS_FUNDED = "funded";

  // Mock external calls
  private mockUserRegistered = new Map<string, boolean>([["farmer1", true]]);
  private mockCollateralOwners = new Map<number, string>([[1, "farmer1"], [2, "farmer1"]]);
  private mockStxBalance = new Map<string, number>([["lender1", 100000000]]);

  // Increment mock block height for testing time-based logic
  incrementBlockHeight(increment: number = 1) {
    this.blockHeight += increment;
  }

  createLoan(
    caller: string,
    amount: number,
    interestRate: number,
    duration: number,
    nftIds: number[],
    description: string,
    farmLocation: string,
    cropType: string,
    expectedYield: number,
    additionalNotes: string
  ): ClarityResponse<number> {
    if (!this.mockUserRegistered.get(caller)) {
      return { ok: false, value: this.ERR_USER_NOT_REGISTERED };
    }
    if (amount < this.MIN_LOAN_AMOUNT || amount > this.MAX_LOAN_AMOUNT) {
      return { ok: false, value: this.ERR_INVALID_AMOUNT };
    }
    if (interestRate <= 0 || interestRate > this.MAX_INTEREST_RATE) {
      return { ok: false, value: this.ERR_INVALID_RATE };
    }
    if (duration < this.MIN_DURATION || duration > this.MAX_DURATION) {
      return { ok: false, value: this.ERR_INVALID_DURATION };
    }
    if (nftIds.length === 0 || nftIds.length > this.MAX_COLLATERALS) {
      return { ok: false, value: this.ERR_MAX_COLLATERALS_EXCEEDED };
    }
    // Validate collaterals
    for (const nftId of nftIds) {
      if (this.mockCollateralOwners.get(nftId) !== caller) {
        return { ok: false, value: this.ERR_COLLATERAL_INVALID };
      }
    }
    // Mock risk assessment
    const riskScore = expectedYield >= amount ? 80 : 60;
    if (riskScore < this.state.riskThreshold) {
      return { ok: false, value: this.ERR_RISK_ASSESSMENT_FAILED };
    }
    // Mock escrow success
    const loanId = this.state.loanCounter + 1;
    this.state.loans.set(loanId, {
      farmer: caller,
      amountRequested: amount,
      amountFunded: 0,
      interestRate,
      duration,
      collateralNfts: nftIds,
      status: this.LOAN_STATUS_PENDING,
      createdAt: this.blockHeight,
      fundedAt: null,
      expiryAt: null,
      riskScore,
      description,
    });
    this.state.loanMetadata.set(loanId, {
      farmLocation,
      cropType,
      expectedYield,
      additionalNotes,
    });
    this.state.loanCounter = loanId;
    return { ok: true, value: loanId };
  }

  updateLoanTerms(
    caller: string,
    loanId: number,
    newAmount?: number,
    newRate?: number,
    newDuration?: number,
    newDescription?: string
  ): ClarityResponse<boolean> {
    const loan = this.state.loans.get(loanId);
    if (!loan) {
      return { ok: false, value: this.ERR_LOAN_NOT_FOUND };
    }
    if (loan.farmer !== caller) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (loan.status !== this.LOAN_STATUS_PENDING) {
      return { ok: false, value: this.ERR_LOAN_NOT_PENDING };
    }
    this.state.loans.set(loanId, {
      ...loan,
      amountRequested: newAmount ?? loan.amountRequested,
      interestRate: newRate ?? loan.interestRate,
      duration: newDuration ?? loan.duration,
      description: newDescription ?? loan.description,
    });
    return { ok: true, value: true };
  }

  cancelLoan(caller: string, loanId: number): ClarityResponse<boolean> {
    const loan = this.state.loans.get(loanId);
    if (!loan) {
      return { ok: false, value: this.ERR_LOAN_NOT_FOUND };
    }
    if (loan.farmer !== caller) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (loan.status !== this.LOAN_STATUS_PENDING) {
      return { ok: false, value: this.ERR_LOAN_NOT_PENDING };
    }
    if (loan.amountFunded > 0) {
      return { ok: false, value: this.ERR_ALREADY_FUNDED };
    }
    // Mock release collateral
    this.state.loans.set(loanId, { ...loan, status: "cancelled" });
    return { ok: true, value: true };
  }

  fundLoan(caller: string, loanId: number, fundAmount: number): ClarityResponse<boolean> {
    const loan = this.state.loans.get(loanId);
    if (!loan) {
      return { ok: false, value: this.ERR_LOAN_NOT_FOUND };
    }
    if (loan.status !== this.LOAN_STATUS_PENDING && loan.status !== this.LOAN_STATUS_FUNDING) {
      return { ok: false, value: this.ERR_INVALID_STATUS };
    }
    if (fundAmount <= 0) {
      return { ok: false, value: this.ERR_INVALID_AMOUNT };
    }
    const newFunded = loan.amountFunded + fundAmount;
    if (newFunded > loan.amountRequested) {
      return { ok: false, value: this.ERR_INVALID_AMOUNT };
    }
    // Mock STX transfer
    const lenderBalance = this.mockStxBalance.get(caller) ?? 0;
    if (lenderBalance < fundAmount) {
      return { ok: false, value: this.ERR_INVALID_AMOUNT };
    }
    this.mockStxBalance.set(caller, lenderBalance - fundAmount);
    const historyKey = `${loanId}-${caller}`;
    this.state.loanFundingHistory.set(historyKey, { amount: fundAmount, timestamp: this.blockHeight });
    let newStatus = this.LOAN_STATUS_FUNDING;
    let fundedAt: number | null = null;
    let expiryAt: number | null = null;
    if (newFunded >= loan.amountRequested) {
      newStatus = this.LOAN_STATUS_FUNDED;
      fundedAt = this.blockHeight;
      expiryAt = this.blockHeight + loan.duration;
      // Mock disburse to farmer
    }
    this.state.loans.set(loanId, { ...loan, amountFunded: newFunded, status: newStatus, fundedAt, expiryAt });
    return { ok: true, value: true };
  }

  setPlatformFee(caller: string, newFee: number): ClarityResponse<boolean> {
    if (caller !== "admin") {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (newFee > 500) {
      return { ok: false, value: this.ERR_INVALID_PARAMETER };
    }
    this.state.platformFeeBasisPoints = newFee;
    return { ok: true, value: true };
  }

  setRiskThreshold(caller: string, newThreshold: number): ClarityResponse<boolean> {
    if (caller !== "admin") {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (newThreshold < 50 || newThreshold > 90) {
      return { ok: false, value: this.ERR_INVALID_PARAMETER };
    }
    this.state.riskThreshold = newThreshold;
    return { ok: true, value: true };
  }

  getLoanDetails(loanId: number): ClarityResponse<LoanDetails | null> {
    return { ok: true, value: this.state.loans.get(loanId) ?? null };
  }

  getLoanMetadata(loanId: number): ClarityResponse<LoanMetadata | null> {
    return { ok: true, value: this.state.loanMetadata.get(loanId) ?? null };
  }

  getLoanFunding(loanId: number, lender: string): ClarityResponse<FundingHistory | null> {
    const key = `${loanId}-${lender}`;
    return { ok: true, value: this.state.loanFundingHistory.get(key) ?? null };
  }

  getPlatformFee(): ClarityResponse<number> {
    return { ok: true, value: this.state.platformFeeBasisPoints };
  }

  getRiskThreshold(): ClarityResponse<number> {
    return { ok: true, value: this.state.riskThreshold };
  }

  calculateInterest(loanId: number): ClarityResponse<number> {
    const loan = this.state.loans.get(loanId);
    if (!loan || loan.status !== this.LOAN_STATUS_FUNDED) {
      return { ok: true, value: 0 };
    }
    const interest = (loan.amountRequested * loan.interestRate) / 10000;
    return { ok: true, value: interest };
  }

  isLoanExpired(loanId: number): ClarityResponse<boolean> {
    const loan = this.state.loans.get(loanId);
    if (!loan || !loan.expiryAt) {
      return { ok: true, value: false };
    }
    return { ok: true, value: this.blockHeight > loan.expiryAt };
  }

  requestExtension(caller: string, loanId: number, additionalBlocks: number): ClarityResponse<boolean> {
    const loan = this.state.loans.get(loanId);
    if (!loan) {
      return { ok: false, value: this.ERR_LOAN_NOT_FOUND };
    }
    if (loan.farmer !== caller) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (loan.status !== this.LOAN_STATUS_FUNDED) {
      return { ok: false, value: this.ERR_INVALID_STATUS };
    }
    if (additionalBlocks > 52560) {
      return { ok: false, value: this.ERR_INVALID_DURATION };
    }
    if (!loan.expiryAt) {
      return { ok: false, value: this.ERR_LOAN_NOT_FOUND };
    }
    this.state.loans.set(loanId, { ...loan, expiryAt: loan.expiryAt + additionalBlocks });
    return { ok: true, value: true };
  }

  updateRiskScore(caller: string, loanId: number, newScore: number): ClarityResponse<boolean> {
    if (caller !== "oracle") {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (newScore > 100) {
      return { ok: false, value: this.ERR_INVALID_PARAMETER };
    }
    const loan = this.state.loans.get(loanId);
    if (!loan) {
      return { ok: true, value: false };
    }
    this.state.loans.set(loanId, { ...loan, riskScore: newScore });
    return { ok: true, value: true };
  }
}

// Test setup
const accounts = {
  admin: "admin",
  farmer1: "farmer1",
  lender1: "lender1",
  oracle: "oracle",
  unauthorized: "unauthorized",
};

describe("LoanRequest Contract", () => {
  let contract: LoanRequestMock;

  beforeEach(() => {
    contract = new LoanRequestMock();
    vi.resetAllMocks();
  });

  it("should create a new loan successfully", () => {
    const result = contract.createLoan(
      accounts.farmer1,
      2000000,
      500,
      100,
      [1, 2],
      "Loan for corn harvest",
      "Rural Area",
      "Corn",
      3000000,
      "Additional notes here"
    );
    expect(result).toEqual({ ok: true, value: 1 });

    const details = contract.getLoanDetails(1);
    expect(details.ok).toBe(true);
    expect(details.value).toMatchObject({
      farmer: accounts.farmer1,
      amountRequested: 2000000,
      amountFunded: 0,
      interestRate: 500,
      duration: 100,
      collateralNfts: [1, 2],
      status: "pending",
      riskScore: 80,
    });

    const metadata = contract.getLoanMetadata(1);
    expect(metadata.ok).toBe(true);
    expect(metadata.value).toMatchObject({
      farmLocation: "Rural Area",
      cropType: "Corn",
      expectedYield: 3000000,
      additionalNotes: "Additional notes here",
    });
  });

  it("should fail to create loan with invalid amount", () => {
    const result = contract.createLoan(
      accounts.farmer1,
      500000, // Below min
      500,
      100,
      [1],
      "Invalid",
      "Loc",
      "Crop",
      1000000,
      "Notes"
    );
    expect(result).toEqual({ ok: false, value: 101 });
  });

  it("should fail risk assessment if yield too low", () => {
    const result = contract.createLoan(
      accounts.farmer1,
      2000000,
      500,
      100,
      [1],
      "Low yield",
      "Loc",
      "Crop",
      1000000, // Less than amount
      "Notes"
    );
    expect(result).toEqual({ ok: false, value: 112 });
  });

  it("should update loan terms successfully", () => {
    contract.createLoan(
      accounts.farmer1,
      2000000,
      500,
      100,
      [1],
      "Original",
      "Loc",
      "Crop",
      3000000,
      "Notes"
    );

    const updateResult = contract.updateLoanTerms(accounts.farmer1, 1, 2500000, 600, undefined, "Updated desc");
    expect(updateResult).toEqual({ ok: true, value: true });

    const details = contract.getLoanDetails(1);
    expect(details.value).toMatchObject({
      amountRequested: 2500000,
      interestRate: 600,
      duration: 100,
      description: "Updated desc",
    });
  });

  it("should prevent unauthorized update", () => {
    contract.createLoan(
      accounts.farmer1,
      2000000,
      500,
      100,
      [1],
      "Original",
      "Loc",
      "Crop",
      3000000,
      "Notes"
    );

    const updateResult = contract.updateLoanTerms(accounts.unauthorized, 1, 2500000);
    expect(updateResult).toEqual({ ok: false, value: 100 });
  });

  it("should cancel pending loan", () => {
    contract.createLoan(
      accounts.farmer1,
      2000000,
      500,
      100,
      [1],
      "To cancel",
      "Loc",
      "Crop",
      3000000,
      "Notes"
    );

    const cancelResult = contract.cancelLoan(accounts.farmer1, 1);
    expect(cancelResult).toEqual({ ok: true, value: true });

    const details = contract.getLoanDetails(1);
    expect(details.value?.status).toBe("cancelled");
  });

  it("should fund loan partially and fully", () => {
    contract.createLoan(
      accounts.farmer1,
      2000000,
      500,
      100,
      [1],
      "To fund",
      "Loc",
      "Crop",
      3000000,
      "Notes"
    );

    const partialFund = contract.fundLoan(accounts.lender1, 1, 1000000);
    expect(partialFund).toEqual({ ok: true, value: true });
    let details = contract.getLoanDetails(1);
    expect(details.value).toMatchObject({ amountFunded: 1000000, status: "funding" });

    const fullFund = contract.fundLoan(accounts.lender1, 1, 1000000);
    expect(fullFund).toEqual({ ok: true, value: true });
    details = contract.getLoanDetails(1);
    expect(details.value).toMatchObject({
      amountFunded: 2000000,
      status: "funded",
      fundedAt: 1000,
      expiryAt: 1100,
    });
  });

  it("should set platform fee as admin", () => {
    const setFee = contract.setPlatformFee(accounts.admin, 100);
    expect(setFee).toEqual({ ok: true, value: true });
    expect(contract.getPlatformFee()).toEqual({ ok: true, value: 100 });
  });

  it("should check if loan is expired", () => {
    contract.createLoan(
      accounts.farmer1,
      2000000,
      500,
      100,
      [1],
      "Expiry test",
      "Loc",
      "Crop",
      3000000,
      "Notes"
    );
    contract.fundLoan(accounts.lender1, 1, 2000000);

    let expired = contract.isLoanExpired(1);
    expect(expired).toEqual({ ok: true, value: false });

    contract.incrementBlockHeight(200);
    expired = contract.isLoanExpired(1);
    expect(expired).toEqual({ ok: true, value: true });
  });

  it("should request extension successfully", () => {
    contract.createLoan(
      accounts.farmer1,
      2000000,
      500,
      100,
      [1],
      "Extension test",
      "Loc",
      "Crop",
      3000000,
      "Notes"
    );
    contract.fundLoan(accounts.lender1, 1, 2000000);

    const extension = contract.requestExtension(accounts.farmer1, 1, 50);
    expect(extension).toEqual({ ok: true, value: true });

    const details = contract.getLoanDetails(1);
    expect(details.value?.expiryAt).toBe(1150); // Original 1100 + 50
  });

  it("should update risk score as oracle", () => {
    contract.createLoan(
      accounts.farmer1,
      2000000,
      500,
      100,
      [1],
      "Risk update",
      "Loc",
      "Crop",
      3000000,
      "Notes"
    );

    const update = contract.updateRiskScore(accounts.oracle, 1, 90);
    expect(update).toEqual({ ok: true, value: true });

    const details = contract.getLoanDetails(1);
    expect(details.value?.riskScore).toBe(90);
  });

  it("should prevent unauthorized risk update", () => {
    contract.createLoan(
      accounts.farmer1,
      2000000,
      500,
      100,
      [1],
      "Unauthorized risk",
      "Loc",
      "Crop",
      3000000,
      "Notes"
    );

    const update = contract.updateRiskScore(accounts.unauthorized, 1, 90);
    expect(update).toEqual({ ok: false, value: 100 });
  });
});