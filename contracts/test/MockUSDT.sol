// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;
import {ERC20} from "solady/src/tokens/ERC20.sol";
contract MockUSDT is ERC20 {
    function name() public pure override returns (string memory) { return "Practice USDT"; }
    function symbol() public pure override returns (string memory) { return "pUSDT"; }
    function mint(address to, uint256 amount) external { _mint(to, amount); }
}
