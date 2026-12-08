describe("Cocina KDS — Desabasto y Navegación Operativa (CP-K07 a CP-K08)", () => {
  beforeEach(() => {
    cy.mockKitchenApi();
    cy.visit("/login");
    cy.loginKitchenSession();
    cy.visit("/");
    cy.wait(["@getProducts", "@getActiveOrders"]);
  });

  it("CP-K07: Permite pausar y reactivar un producto desde el modal Reportar Desabasto", () => {
    cy.contains("button", "DESABASTO").click();
    cy.contains("Reportar desabasto").should("be.visible");
    cy.contains("Carnitas de Cerdo (por kg)").should("be.visible");

    cy.get('[role="dialog"]').within(() => {
      cy.contains("li", "Carnitas de Cerdo (por kg)").contains("button", "Pausar").click();
    });
    cy.wait("@patchAvailability").its("request.body.isAvailable").should("eq", false);

    cy.get('[role="dialog"]').within(() => {
      cy.contains("li", "Carnitas de Cerdo (por kg)").contains("button", "Reactivar").click();
    });
    cy.wait("@patchAvailability").its("request.body.isAvailable").should("eq", true);
    cy.screenshot("CP-K07-modal-desabasto");
  });

  it("CP-K08: Navega a Pesaje y Porciones, Historial Completadas y cierra sesión", () => {
    cy.contains("a", "Pesaje y Porciones").click();
    cy.url().should("include", "/porciones");
    cy.contains("CARNE POR CORTAR / PESAR").should("be.visible");

    cy.contains("a", "Historial Completadas").click();
    cy.url().should("include", "/historial");
    cy.screenshot("CP-K08-navegacion-historial");

    cy.intercept("POST", "**/api/auth/logout", { statusCode: 200, body: { message: "ok" } });
    cy.get('button[title="Cerrar sesión"]').click();
    cy.url().should("include", "/login");
  });
});
