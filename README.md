# 🌾 AgriLend: Peer-to-Peer Lending for Small-Scale Farmers

Welcome to AgriLend, a decentralized peer-to-peer lending platform built on the Stacks blockchain! This project empowers small-scale farmers in developing nations by enabling them to secure loans using future crop yields as collateral, represented as NFTs. By leveraging blockchain, we eliminate intermediaries, reduce costs, and provide transparent, verifiable lending to address financial exclusion in agriculture— a real-world problem where millions of farmers lack access to credit due to traditional banking barriers.

## ✨ Features

🌽 Mint crop yield NFTs as collateral for loans  
💰 Create and fund loan requests peer-to-peer  
🔒 Secure collateral escrow and automatic release/liquidation  
📈 Oracle integration for real-time crop yield verification  
💸 Repayment tracking with interest accrual  
⚖️ Dispute resolution for defaults or yield shortfalls  
📊 Governance for platform updates and fee management  
🔐 User verification to ensure legitimate farmers and lenders  
🚫 Fraud prevention through immutable records  

## 🛠 How It Works

AgriLend uses 8 smart contracts written in Clarity to handle the end-to-end lending process securely and efficiently. Here's a breakdown:

### Core Smart Contracts
1. **UserRegistry.clar**: Registers and verifies users (farmers and lenders) with basic KYC-like data stored on-chain for trust.
2. **CropYieldNFT.clar**: Allows farmers to mint NFTs representing projected crop yields, including details like crop type, expected harvest date, and quantity.
3. **LoanRequest.clar**: Farmers create loan requests specifying amount, interest rate, duration, and attach crop yield NFTs as collateral.
4. **LendingPool.clar**: Lenders browse and fund loan requests; handles pooling of funds if multiple lenders contribute to a single loan.
5. **CollateralEscrow.clar**: Manages escrow of NFTs during the loan period; releases back to farmer on repayment or to lender on default.
6. **RepaymentTracker.clar**: Tracks repayments, calculates interest, and automates partial or full settlements.
7. **YieldOracle.clar**: Integrates with external oracles to verify actual crop yields post-harvest, triggering liquidation if yields fall short.
8. **Governance.clar**: Enables token holders (e.g., platform users) to vote on parameters like fees, interest caps, or upgrades.

**For Farmers**  
- Register via UserRegistry and mint a CropYieldNFT with your farm details.  
- Create a loan request in LoanRequest, attaching your NFT as collateral.  
- Once funded, funds are transferred to you, and collateral is escrowed.  
- After harvest, repay via RepaymentTracker; oracle verifies yield to release collateral.

**For Lenders**  
- Register and browse active loan requests.  
- Fund loans through LendingPool.  
- Monitor repayments; on default, claim collateral NFTs which can be sold or redeemed.  

**For Verifiers/Oracles**  
- Use YieldOracle to input verified harvest data (e.g., from trusted third-party APIs or on-chain feeds).  
- This ensures fairness and automates dispute outcomes.

That's it! AgriLend brings financial inclusion to agriculture, reducing default risks with tangible collateral while fostering trust through blockchain transparency. Deploy on Stacks for Bitcoin-secured reliability.