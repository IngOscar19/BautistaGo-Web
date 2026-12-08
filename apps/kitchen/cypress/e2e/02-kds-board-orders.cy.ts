describe("Cocina KDS — Tablero de Comandas y Transiciones (CP-K04 a CP-K06)", () => {
  beforeEach(() => {
    cy.mockKitchenApi();
    cy.visit("/login");
    cy.loginKitchenSession();
    cy.visit("/");
    cy.wait(["@getProducts", "@getActiveOrders"]);
  });

  it("CP-K04: Avanza una comanda de RECIBIDO • EN COLA a EN CAZO & PESAJE", () => {
    cy.contains("BG-101").should("be.visible");
    cy.contains("button", "PASAR A CAZO / PESAJE").click();

    cy.wait("@patchOrderStatus").its("response.body.status").should("eq", "IN_PREPARATION");
    cy.contains("button", "MARCAR LISTO / EMPACADO").should("be.visible");
    cy.screenshot("CP-K04-pasar-a-cazo");
  });

  it("CP-K05: Avanza una comanda de EN CAZO & PESAJE a LISTO PARA DESPACHO sin checkboxes", () => {
    cy.contains("BG-102").should("be.visible");
    cy.get('input[type="checkbox"]').should("not.exist");

    cy.contains("button", "MARCAR LISTO / EMPACADO").first().click();

    cy.wait("@patchOrderStatus").its("response.body.status").should("eq", "READY_FOR_PICKUP");
    cy.screenshot("CP-K05-marcar-listo-sin-checkbox");
  });

  it("CP-K06: Permite cancelar una comanda desde cocina tras confirmación", () => {
    cy.get('button[title="Cancelar comanda"]').first().click();
    cy.contains("button", "¿Cancelar?").click();

    cy.wait("@cancelOrder");
    cy.contains("BG-101").should("not.exist");
    cy.screenshot("CP-K06-cancelar-comanda");
  });
});
